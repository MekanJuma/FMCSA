const express = require('express');
const cors = require('cors');
const fs = require('fs-extra');
const csv = require('csv-parser');
const path = require('path');
const { DuckDBInstance, DuckDBTimestampValue } = require("@duckdb/node-api");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// DuckDB setup
let instance = null;
let connection = null;

// Data storage
let metadata = {};
let currentFilters = {};
let csvPath = '';

// Export job management
const exportJobs = new Map();
let nextJobId = 1;

// Generate unique job ID
function generateJobId() {
    return `export_${nextJobId++}_${Date.now()}`;
}

// Create export job
function createExportJob(filters, sortBy, sortOrder) {
    const jobId = generateJobId();
    const job = {
        id: jobId,
        status: 'queued',
        filters: filters,
        sortBy: sortBy,
        sortOrder: sortOrder,
        total: 0,
        processed: 0,
        chunks: [],
        createdAt: new Date(),
        error: null
    };
    
    exportJobs.set(jobId, job);
    
    // Start processing in background
    processExportJob(jobId);
    
    return jobId;
}

// Process export job in background
async function processExportJob(jobId) {
    const job = exportJobs.get(jobId);
    if (!job) return;
    
    try {
        job.status = 'processing';
        
        // Get total count first
        const { whereClause, params } = buildWhereClause(job.filters);
        const countQuery = `SELECT COUNT(*) as total FROM fmcsa_data ${whereClause}`;
        
        let totalResult;
        if (params.length > 0) {
            const countResult = await connection.run(countQuery, params);
            const countChunks = await countResult.fetchAllChunks();
            totalResult = countChunks[0].getRows()[0][0];
        } else {
            const countResult = await connection.run(countQuery);
            const countChunks = await countResult.fetchAllChunks();
            totalResult = countChunks[0].getRows()[0][0];
        }
        
        if (typeof totalResult === 'bigint') {
            totalResult = parseInt(totalResult.toString());
        }
        
        job.total = totalResult;
        
        if (job.total === 0) {
            job.status = 'completed';
            return;
        }
        
        // Process in chunks
        const chunkSize = 1000; // Process 1000 records at a time
        const totalChunks = Math.ceil(job.total / chunkSize);
        
        for (let chunk = 0; chunk < totalChunks; chunk++) {
            const offset = chunk * chunkSize;
            const orderByClause = buildOrderByClause(job.sortBy, job.sortOrder);
            
            const dataQuery = `
                SELECT * FROM fmcsa_data 
                ${whereClause}
                ${orderByClause}
                LIMIT ${chunkSize} OFFSET ${offset}
            `;
            
            let dataResult;
            if (params.length > 0) {
                dataResult = await connection.run(dataQuery, params);
            } else {
                dataResult = await connection.run(dataQuery);
            }
            
            const chunks = await dataResult.fetchAllChunks();
            let rows = [];
            
            for (const chunk of chunks) {
                const chunkRows = chunk.getRows();
                rows = rows.concat(chunkRows);
            }
            
            // Sanitize and convert to CSV format
            const csvChunk = rows.map(row => {
                const sanitizedRow = sanitizeRow(row);
                return sanitizedRow.map(value => {
                    if (typeof value === 'string' && value.includes(',')) {
                        return `"${value.replace(/"/g, '""')}"`;
                    }
                    return value;
                }).join(',');
            }).join('\n');
            
            job.chunks.push(csvChunk);
            job.processed += rows.length;
            
            // Small delay to prevent overwhelming the system
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        
        job.status = 'completed';
        
    } catch (error) {
        console.error('Export job error:', error);
        job.status = 'failed';
        job.error = error.message;
    }
}

// Get CSV headers
function getCSVHeaders() {
    return [
        'DOT_NUMBER', 'LEGAL_NAME', 'DBA_NAME', 'CARRIER_OPERATION', 'HM_FLAG', 'PC_FLAG',
        'PHY_STREET', 'PHY_CITY', 'PHY_STATE', 'PHY_ZIP', 'PHY_COUNTRY',
        'MAILING_STREET', 'MAILING_CITY', 'MAILING_STATE', 'MAILING_ZIP', 'MAILING_COUNTRY',
        'TELEPHONE', 'FAX', 'EMAIL_ADDRESS',
        'MCS150_DATE', 'MCS150_MILEAGE', 'MCS150_MILEAGE_YEAR',
        'ADD_DATE', 'OIC_STATE', 'NBR_POWER_UNIT', 'DRIVER_TOTAL',
        'RECENT_MILEAGE', 'RECENT_MILEAGE_YEAR', 'VMT_SOURCE_ID',
        'PRIVATE_ONLY', 'AUTHORIZED_FOR_HIRE', 'EXEMPT_FOR_HIRE', 'PRIVATE_PROPERTY',
        'PRIVATE_PASSENGER_BUSINESS', 'PRIVATE_PASSENGER_NONBUSINESS', 'MIGRANT',
        'US_MAIL', 'FEDERAL_GOVERNMENT', 'STATE_GOVERNMENT', 'LOCAL_GOVERNMENT',
        'INDIAN_TRIBE', 'OP_OTHER'
    ].join(',');
}

// Initialize DuckDB and load data
async function initializeDatabase() {
    try {
        csvPath = path.join(__dirname, 'data/FMCSA_CENSUS1_2025Jul.csv');
        
        if (!instance) {
            instance = await DuckDBInstance.create(":memory:");
        }

        if (!connection) {
            connection = await instance.connect();
        }

        // Create table from CSV
        await connection.run(`DROP TABLE IF EXISTS fmcsa_data`);
        await connection.run(
            `CREATE TABLE fmcsa_data AS SELECT * FROM read_csv_auto('${csvPath.replace(/\\/g, '/')}')`
        );
        console.log('DuckDB table created successfully');

        // Get total count
        const countResult = await connection.run('SELECT COUNT(*) as count FROM fmcsa_data');
        const countChunks = await countResult.fetchAllChunks();
        const totalCount = countChunks[0].getRows()[0][0];
        
        console.log(`Loaded ${totalCount.toLocaleString()} records into DuckDB`);
        
    } catch (error) {
        console.error('Failed to initialize database:', error);
        throw error;
    }
}

// Load metadata using DuckDB
async function loadMetadata() {
    try {
        const metadataPath = path.join(__dirname, 'data/FMCSA_Metadata.csv');
        
        // Create metadata table
        await connection.run(`DROP TABLE IF EXISTS fmcsa_metadata`);
        await connection.run(
            `CREATE TABLE fmcsa_metadata AS SELECT * FROM read_csv_auto('${metadataPath.replace(/\\/g, '/')}')`
        );
        
        // Query metadata
        const result = await connection.run('SELECT * FROM fmcsa_metadata');
        const chunks = await result.fetchAllChunks();
        
        // Convert to metadata object
        for (const chunk of chunks) {
            const rows = chunk.getRows();
            for (const row of rows) {
                const sanitizedRow = sanitizeRow(row);
                metadata[sanitizedRow[0]] = sanitizedRow[1]; // Column Name -> Description
            }
        }
        
        console.log('Metadata loaded successfully using DuckDB');
        console.log(`Loaded ${Object.keys(metadata).length} field descriptions`);
        
    } catch (error) {
        console.error('Error loading metadata:', error);
        throw error;
    }
}

// Sanitize row data to handle BigInt and other special types
function sanitizeRow(row) {
    return row.map((value) => {
        if (value instanceof DuckDBTimestampValue) {
            return new Date(Number(value.micros) / 1000);
        }
        if (typeof value === 'bigint') {
            return value.toString();
        }
        return value;
    });
}

// Build WHERE clause from filters
function buildWhereClause(filters) {
    const conditions = [];
    const params = [];

    // Define field types
    const numericFields = ['DOT_NUMBER', 'MCS150_MILEAGE', 'MCS150_MILEAGE_YEAR', 'NBR_POWER_UNIT', 'DRIVER_TOTAL', 'RECENT_MILEAGE', 'RECENT_MILEAGE_YEAR', 'VMT_SOURCE_ID'];

    for (const [key, value] of Object.entries(filters)) {
        if (key === 'NBR_POWER_UNIT_RANGE') {
            // For Power Units range filter
            const rangeConditions = [];
            if (value.start) {
                rangeConditions.push(`NBR_POWER_UNIT >= ?`);
                params.push(parseInt(value.start));
            }
            if (value.end) {
                rangeConditions.push(`NBR_POWER_UNIT <= ?`);
                params.push(parseInt(value.end));
            }
            if (rangeConditions.length > 0) {
                conditions.push(`(${rangeConditions.join(' AND ')})`);
            }
        } else if (value && value.trim && value.trim() !== '') {
            if (key === 'DOT_NUMBER') {
                // For DOT_NUMBER, use direct comparison
                conditions.push(`${key} = ?`);
                params.push(value);
            } else if (key === 'COMPANY_SEARCH') {
                // For company search, search in both LEGAL_NAME and DBA_NAME
                conditions.push(`(LOWER(LEGAL_NAME) LIKE LOWER(?) OR LOWER(DBA_NAME) LIKE LOWER(?))`);
                params.push(`%${value}%`);
                params.push(`%${value}%`);
            } else if (key === 'CITY_SEARCH') {
                // For city search, search in both PHY_CITY and MAILING_CITY
                conditions.push(`(LOWER(PHY_CITY) LIKE LOWER(?) OR LOWER(MAILING_CITY) LIKE LOWER(?))`);
                params.push(`%${value}%`);
                params.push(`%${value}%`);
            } else if (key === 'STATE_SEARCH') {
                // For state search, search in both PHY_STATE and MAILING_STATE
                conditions.push(`(LOWER(PHY_STATE) LIKE LOWER(?) OR LOWER(MAILING_STATE) LIKE LOWER(?))`);
                params.push(`%${value}%`);
                params.push(`%${value}%`);
            } else if (numericFields.includes(key)) {
                // For other numeric fields, use direct comparison
                conditions.push(`${key} = ?`);
                params.push(value);
            } else {
                // For other string fields, use LOWER() for case-insensitive search
                conditions.push(`LOWER(${key}) LIKE LOWER(?)`);
                params.push(`%${value}%`);
            }
        }
    }

    return {
        whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
        params: params
    };
}

// Build ORDER BY clause
function buildOrderByClause(sortBy, sortOrder) {
    const validColumns = [
        'DOT_NUMBER', 'LEGAL_NAME', 'DBA_NAME', 'CARRIER_OPERATION', 
        'HM_FLAG', 'PC_FLAG', 'PHY_STREET', 'MAILING_STREET'
    ];
    
    if (!validColumns.includes(sortBy)) {
        sortBy = 'DOT_NUMBER';
    }
    
    const order = sortOrder.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    return `ORDER BY ${sortBy} ${order}`;
}

// Get paginated data using DuckDB
async function getPaginatedData(filters, sortBy, sortOrder, page, pageSize = 100) {
    const { whereClause, params } = buildWhereClause(filters);
    const orderByClause = buildOrderByClause(sortBy, sortOrder);
    const offset = page * pageSize;

    // Count total filtered records
    const countQuery = `
        SELECT COUNT(*) as total 
        FROM fmcsa_data 
        ${whereClause}
    `;

    let totalResult;
    if (params.length > 0) {
        const countResult = await connection.run(countQuery, params);
        const countChunks = await countResult.fetchAllChunks();
        totalResult = countChunks[0].getRows()[0][0];
    } else {
        const countResult = await connection.run(countQuery);
        const countChunks = await countResult.fetchAllChunks();
        totalResult = countChunks[0].getRows()[0][0];
    }

    // Convert BigInt to string if needed
    if (typeof totalResult === 'bigint') {
        totalResult = totalResult.toString();
    }

    // Get paginated data
    const dataQuery = `
        SELECT * 
        FROM fmcsa_data 
        ${whereClause}
        ${orderByClause}
        LIMIT ${pageSize} OFFSET ${offset}
    `;

    let dataResult;
    if (params.length > 0) {
        const result = await connection.run(dataQuery, params);
        const chunks = await result.fetchAllChunks();
        let rows = [];
        for (const chunk of chunks) {
            const chunkRows = chunk.getRows();
            rows = rows.concat(chunkRows);
        }
        dataResult = rows.map(sanitizeRow);
    } else {
        const result = await connection.run(dataQuery);
        const chunks = await result.fetchAllChunks();
        let rows = [];
        for (const chunk of chunks) {
            const chunkRows = chunk.getRows();
            rows = rows.concat(chunkRows);
        }
        dataResult = rows.map(sanitizeRow);
    }

    // Convert rows to objects using column names
    const columnNames = ['DOT_NUMBER', 'LEGAL_NAME', 'DBA_NAME', 'CARRIER_OPERATION', 'HM_FLAG', 'PC_FLAG', 
                        'PHY_STREET', 'PHY_CITY', 'PHY_STATE', 'PHY_ZIP', 'PHY_COUNTRY', 
                        'MAILING_STREET', 'MAILING_CITY', 'MAILING_STATE', 'MAILING_ZIP', 'MAILING_COUNTRY',
                        'TELEPHONE', 'FAX', 'EMAIL_ADDRESS', 'MCS150_DATE', 'MCS150_MILEAGE', 'MCS150_MILEAGE_YEAR',
                        'ADD_DATE', 'OIC_STATE', 'NBR_POWER_UNIT', 'DRIVER_TOTAL', 'RECENT_MILEAGE', 
                        'RECENT_MILEAGE_YEAR', 'VMT_SOURCE_ID', 'PRIVATE_ONLY', 'AUTHORIZED_FOR_HIRE', 
                        'EXEMPT_FOR_HIRE', 'PRIVATE_PROPERTY', 'PRIVATE_PASSENGER_BUSINESS', 
                        'PRIVATE_PASSENGER_NONBUSINESS', 'MIGRANT', 'US_MAIL', 'FEDERAL_GOVERNMENT', 
                        'STATE_GOVERNMENT', 'LOCAL_GOVERNMENT', 'INDIAN_TRIBE', 'OP_OTHER'];

    const dataObjects = dataResult.map(row => {
        const obj = {};
        columnNames.forEach((colName, index) => {
            let value = row[index];
            // Convert BigInt to string
            if (typeof value === 'bigint') {
                value = value.toString();
            }
            obj[colName] = value;
        });
        return obj;
    });

    return {
        data: dataObjects,
        total: totalResult,
        page,
        pageSize,
        hasMore: (offset + pageSize) < totalResult
    };
}

// API Routes

// Get metadata
app.get('/api/metadata', (req, res) => {
    res.json(metadata);
});

// Get paginated data
app.get('/api/data', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const pageSize = parseInt(req.query.pageSize) || 100;
        const sortBy = req.query.sortBy || 'DOT_NUMBER';
        const sortOrder = req.query.sortOrder || 'asc';
        
        const result = await getPaginatedData(currentFilters, sortBy, sortOrder, page, pageSize);
        res.json(result);
    } catch (error) {
        console.error('Error getting paginated data:', error);
        res.status(500).json({ error: 'Failed to retrieve data' });
    }
});

// Apply filters
app.post('/api/filters', async (req, res) => {
    try {
        currentFilters = req.body;
        
        // Get count of filtered results
        const result = await getPaginatedData(currentFilters, 'DOT_NUMBER', 'asc', 0, 1);
        
        res.json({
            total: result.total,
            message: 'Filters applied successfully'
        });
    } catch (error) {
        console.error('Error applying filters:', error);
        res.status(500).json({ error: 'Failed to apply filters' });
    }
});

// Get single record by DOT number
app.get('/api/record/:dotNumber', async (req, res) => {
    try {
        const dotNumber = req.params.dotNumber;
        
        const query = `
            SELECT * 
            FROM fmcsa_data 
            WHERE DOT_NUMBER = ?
            LIMIT 1
        `;
        
        const result = await connection.run(query, [dotNumber]);
        const chunks = await result.fetchAllChunks();
        
        if (chunks.length > 0 && chunks[0].getRows().length > 0) {
            const row = sanitizeRow(chunks[0].getRows()[0]);
            const columnNames = ['DOT_NUMBER', 'LEGAL_NAME', 'DBA_NAME', 'CARRIER_OPERATION', 'HM_FLAG', 'PC_FLAG', 
                                'PHY_STREET', 'PHY_CITY', 'PHY_STATE', 'PHY_ZIP', 'PHY_COUNTRY', 
                                'MAILING_STREET', 'MAILING_CITY', 'MAILING_STATE', 'MAILING_ZIP', 'MAILING_COUNTRY',
                                'TELEPHONE', 'FAX', 'EMAIL_ADDRESS', 'MCS150_DATE', 'MCS150_MILEAGE', 'MCS150_MILEAGE_YEAR',
                                'ADD_DATE', 'OIC_STATE', 'NBR_POWER_UNIT', 'DRIVER_TOTAL', 'RECENT_MILEAGE', 
                                'RECENT_MILEAGE_YEAR', 'VMT_SOURCE_ID', 'PRIVATE_ONLY', 'AUTHORIZED_FOR_HIRE', 
                                'EXEMPT_FOR_HIRE', 'PRIVATE_PROPERTY', 'PRIVATE_PASSENGER_BUSINESS', 
                                'PRIVATE_PASSENGER_NONBUSINESS', 'MIGRANT', 'US_MAIL', 'FEDERAL_GOVERNMENT', 
                                'STATE_GOVERNMENT', 'LOCAL_GOVERNMENT', 'INDIAN_TRIBE', 'OP_OTHER'];
            
            const obj = {};
            columnNames.forEach((colName, index) => {
                let value = row[index];
                // Convert BigInt to string
                if (typeof value === 'bigint') {
                    value = value.toString();
                }
                obj[colName] = value;
            });
            
            res.json(obj);
        } else {
            res.status(404).json({ error: 'Record not found' });
        }
    } catch (error) {
        console.error('Error getting record:', error);
        res.status(500).json({ error: 'Failed to retrieve record' });
    }
});

// Export API endpoints
app.post('/api/export', async (req, res) => {
    try {
        const { filters, sortBy, sortOrder } = req.body;
        
        // Validate filters
        if (!filters || Object.keys(filters).length === 0) {
            return res.json({
                success: false,
                message: 'Please apply some filters before exporting.'
            });
        }
        
        // Create export job
        const jobId = createExportJob(filters, sortBy || 'DOT_NUMBER', sortOrder || 'ASC');
        
        res.json({
            success: true,
            jobId: jobId,
            message: 'Export job started successfully.'
        });
        
    } catch (error) {
        console.error('Export API error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to start export job.'
        });
    }
});

app.get('/api/export/status/:jobId', (req, res) => {
    try {
        const { jobId } = req.params;
        const job = exportJobs.get(jobId);
        
        if (!job) {
            return res.status(404).json({
                success: false,
                message: 'Export job not found.'
            });
        }
        
        res.json({
            success: true,
            status: job.status,
            total: job.total,
            processed: job.processed,
            error: job.error
        });
        
    } catch (error) {
        console.error('Export status API error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get export status.'
        });
    }
});

app.get('/api/export/download/:jobId', (req, res) => {
    try {
        const { jobId } = req.params;
        const job = exportJobs.get(jobId);
        
        if (!job) {
            return res.status(404).json({
                success: false,
                message: 'Export job not found.'
            });
        }
        
        if (job.status !== 'completed') {
            return res.status(400).json({
                success: false,
                message: 'Export job is not completed yet.'
            });
        }
        
        // Combine all chunks with headers
        const csvContent = getCSVHeaders() + '\n' + job.chunks.join('\n');
        
        // Set response headers for CSV download
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="fmcsa_export_${new Date().toISOString().split('T')[0]}.csv"`);
        
        res.send(csvContent);
        
        // Clean up job after download
        exportJobs.delete(jobId);
        
    } catch (error) {
        console.error('Export download API error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to download export file.'
        });
    }
});

// Clean up old export jobs (older than 1 hour)
setInterval(() => {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    for (const [jobId, job] of exportJobs.entries()) {
        if (job.createdAt < oneHourAgo) {
            exportJobs.delete(jobId);
        }
    }
}, 30 * 60 * 1000); // Run every 30 minutes

// Initialize server
async function initializeServer() {
    try {
        console.log('Initializing FMCSA Data Viewer with DuckDB Node API...');
        
        // Initialize DuckDB first
        await initializeDatabase();
        
        // Then load metadata using DuckDB
        await loadMetadata();
        
        app.listen(PORT, () => {
            console.log(`🚀 Server running on http://localhost:${PORT}`);
            console.log('📊 Using DuckDB Node API for efficient CSV querying');
            console.log('📄 Chunk size: 100 rows per page');
        });
    } catch (error) {
        console.error('Failed to initialize server:', error);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down server...');
    process.exit(0);
});

initializeServer();
