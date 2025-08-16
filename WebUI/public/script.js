// FMCSA Data Viewer JavaScript

let currentPage = 0;
let currentSortBy = 'DOT_NUMBER';
let currentSortOrder = 'asc';
let metadata = {};
let isLoading = false;
let hasMoreData = true;

// Export functionality
let exportJobId = null;
let exportPollingInterval = null;

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    hideLoadingOverlay();
    loadMetadata();
    loadData();
    setupEventListeners();
    updateStats();
});

// Hide loading overlay
function hideLoadingOverlay() {
    setTimeout(() => {
        const overlay = document.getElementById('loadingOverlay');
        overlay.classList.add('hidden');
    }, 1000);
}

// Load metadata for tooltips
async function loadMetadata() {
    try {
        const response = await fetch('/api/metadata');
        metadata = await response.json();
        
        // Populate help text tooltips
        populateHelpText();
        
        // Initialize Bootstrap tooltips
        initializeTooltips();
    } catch (error) {
        console.error('Error loading metadata:', error);
    }
}

// Populate help text with metadata
function populateHelpText() {
    const helpElements = document.querySelectorAll('.help-text');
    helpElements.forEach(element => {
        const field = element.getAttribute('data-field');
        const description = metadata[field] || 'No description available';
        element.setAttribute('title', description);
    });
}

// Initialize Bootstrap tooltips
function initializeTooltips() {
    const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
    const tooltipList = tooltipTriggerList.map(function (tooltipTriggerEl) {
        return new bootstrap.Tooltip(tooltipTriggerEl, {
            placement: 'top',
            trigger: 'hover'
        });
    });
    
    // Also initialize tooltips for help-text elements
    const helpElements = document.querySelectorAll('.help-text');
    helpElements.forEach(element => {
        new bootstrap.Tooltip(element, {
            placement: 'top',
            trigger: 'hover',
            html: true
        });
    });
}

// Setup event listeners
function setupEventListeners() {
    // Sortable column headers
    document.querySelectorAll('.sortable').forEach(header => {
        header.addEventListener('click', function() {
            const sortBy = this.dataset.sort;
            if (currentSortBy === sortBy) {
                currentSortOrder = currentSortOrder === 'asc' ? 'desc' : 'asc';
            } else {
                currentSortBy = sortBy;
                currentSortOrder = 'asc';
            }
            
            // Update sort indicators
            document.querySelectorAll('.sortable').forEach(h => {
                h.classList.remove('asc', 'desc');
            });
            this.classList.add(currentSortOrder);
            
            // Reset and reload data
            currentPage = 0;
            loadData(true);
            updateStats();
        });
    });

    // Infinite scroll
    window.addEventListener('scroll', function() {
        if ((window.innerHeight + window.scrollY) >= document.body.offsetHeight - 1000) {
            if (!isLoading && hasMoreData) {
                loadMoreData();
            }
        }
    });

    // Filter input enter key
    document.querySelectorAll('#dotFilter, #companyFilter, #cityFilter, #stateFilter, #powerUnitsStartFilter, #powerUnitsEndFilter').forEach(input => {
        input.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                applyFilters();
            }
        });
    });
}

// Load data with optional reset
async function loadData(reset = false) {
    if (isLoading) return;
    
    isLoading = true;
    showLoading(true);
    
    if (reset) {
        currentPage = 0;
        document.getElementById('tableBody').innerHTML = '';
    }
    
    try {
        const response = await fetch(`/api/data?page=${currentPage}&pageSize=100&sortBy=${currentSortBy}&sortOrder=${currentSortOrder}`);
        const result = await response.json();
        
        if (reset) {
            document.getElementById('tableBody').innerHTML = '';
        }
        
        renderTableRows(result.data);
        updateTotalRecords(result.total);
        hasMoreData = result.hasMore;
        currentPage++;
        updateStats();
        
    } catch (error) {
        console.error('Error loading data:', error);
        showError('Failed to load data. Please try again.');
    } finally {
        isLoading = false;
        showLoading(false);
    }
}

// Load more data for infinite scroll
async function loadMoreData() {
    if (isLoading || !hasMoreData) return;
    
    try {
        const response = await fetch(`/api/data?page=${currentPage}&pageSize=100&sortBy=${currentSortBy}&sortOrder=${currentSortOrder}`);
        const result = await response.json();
        
        renderTableRows(result.data);
        hasMoreData = result.hasMore;
        currentPage++;
        
    } catch (error) {
        console.error('Error loading more data:', error);
    }
}

// Render table rows
function renderTableRows(data) {
    const tbody = document.getElementById('tableBody');
    
    data.forEach(record => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${record.DOT_NUMBER || ''}</strong></td>
            <td>${record.LEGAL_NAME || ''}</td>
            <td>${record.DBA_NAME || ''}</td>
            <td>${formatContactInfo(record.TELEPHONE, 'phone')}</td>
            <td>${formatContactInfo(record.FAX, 'fax')}</td>
            <td>${formatContactInfo(record.EMAIL_ADDRESS, 'email')}</td>
            <td>${formatAddress(record, 'PHY')}</td>
            <td>${formatAddress(record, 'MAILING')}</td>
            <td>${record.NBR_POWER_UNIT || 'N/A'}</td>
        `;
        
        // Add click handler for row expansion
        row.addEventListener('click', function() {
            toggleRowExpansion(this, record);
        });
        
        tbody.appendChild(row);
    });
}

// Format contact information
function formatContactInfo(value, type) {
    if (!value || value.trim() === '') {
        return '<span class="contact-empty">Not provided</span>';
    }
    
    const icons = {
        phone: 'bi-telephone',
        fax: 'bi-printer',
        email: 'bi-envelope'
    };
    
    return `
        <div class="contact-info">
            <div class="contact-item">
                <i class="bi ${icons[type]}"></i>
                <span>${value}</span>
            </div>
        </div>
    `;
}

// Format address
function formatAddress(record, prefix) {
    const city = record[`${prefix}_CITY`] || '';
    const state = record[`${prefix}_STATE`] || '';
    const zip = record[`${prefix}_ZIP`] || '';
    
    if (!city && !state && !zip) {
        return '<span class="contact-empty">Not provided</span>';
    }
    
    return `
        <div class="address-compact">
            <div class="address-city">${city}</div>
            <div class="address-state-zip">${state} ${zip}</div>
        </div>
    `;
}

// Toggle row expansion
function toggleRowExpansion(row, record) {
    const isExpanded = row.classList.contains('expanded');
    
    // Remove expanded class from all rows
    document.querySelectorAll('tbody tr').forEach(r => {
        r.classList.remove('expanded');
        const expandableContent = r.nextElementSibling;
        if (expandableContent && expandableContent.classList.contains('expandable-content')) {
            expandableContent.remove();
        }
    });
    
    if (!isExpanded) {
        row.classList.add('expanded');
        const expandableRow = document.createElement('tr');
        expandableRow.className = 'expandable-content';
        expandableRow.innerHTML = createExpandableContent(record);
        row.parentNode.insertBefore(expandableRow, row.nextSibling);
        
        // Reinitialize tooltips for the new expandable content
        const helpElements = expandableRow.querySelectorAll('.help-text');
        helpElements.forEach(element => {
            const field = element.getAttribute('data-field');
            const description = metadata[field] || 'No description available';
            element.setAttribute('title', description);
            new bootstrap.Tooltip(element, {
                placement: 'top',
                trigger: 'hover',
                html: true
            });
        });
    }
}

// Create expandable content
function createExpandableContent(record) {
    return `
        <td colspan="9">
            <div class="expandable-grid">
                <div class="expandable-section">
                    <h6><i class="bi bi-building"></i> Company Information</h6>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="DOT_NUMBER" title=""></i> DOT Number</span>
                        <span class="detail-value">${record.DOT_NUMBER || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="LEGAL_NAME" title=""></i> Legal Name</span>
                        <span class="detail-value">${record.LEGAL_NAME || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="DBA_NAME" title=""></i> DBA Name</span>
                        <span class="detail-value">${record.DBA_NAME || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="CARRIER_OPERATION" title=""></i> Carrier Operation</span>
                        <span class="detail-value">${record.CARRIER_OPERATION || 'N/A'}</span>
                    </div>
                </div>
                
                <div class="expandable-section">
                    <h6><i class="bi bi-geo-alt"></i> Physical Address</h6>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="PHY_STREET" title=""></i> Street</span>
                        <span class="detail-value">${record.PHY_STREET || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="PHY_CITY" title=""></i> City</span>
                        <span class="detail-value">${record.PHY_CITY || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="PHY_STATE" title=""></i> State</span>
                        <span class="detail-value">${record.PHY_STATE || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="PHY_ZIP" title=""></i> ZIP</span>
                        <span class="detail-value">${record.PHY_ZIP || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="PHY_COUNTRY" title=""></i> Country</span>
                        <span class="detail-value">${record.PHY_COUNTRY || 'N/A'}</span>
                    </div>
                </div>
                
                <div class="expandable-section">
                    <h6><i class="bi bi-envelope"></i> Mailing Address</h6>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="MAILING_STREET" title=""></i> Street</span>
                        <span class="detail-value">${record.MAILING_STREET || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="MAILING_CITY" title=""></i> City</span>
                        <span class="detail-value">${record.MAILING_CITY || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="MAILING_STATE" title=""></i> State</span>
                        <span class="detail-value">${record.MAILING_STATE || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="MAILING_ZIP" title=""></i> ZIP</span>
                        <span class="detail-value">${record.MAILING_ZIP || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="MAILING_COUNTRY" title=""></i> Country</span>
                        <span class="detail-value">${record.MAILING_COUNTRY || 'N/A'}</span>
                    </div>
                </div>
                
                <div class="expandable-section">
                    <h6><i class="bi bi-file-earmark-text"></i> MCS-150 Information</h6>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="MCS150_DATE" title=""></i> Date</span>
                        <span class="detail-value">${record.MCS150_DATE || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="MCS150_MILEAGE" title=""></i> Mileage</span>
                        <span class="detail-value">${record.MCS150_MILEAGE || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="MCS150_MILEAGE_YEAR" title=""></i> Mileage Year</span>
                        <span class="detail-value">${record.MCS150_MILEAGE_YEAR || 'N/A'}</span>
                    </div>
                </div>
                
                <div class="expandable-section">
                    <h6><i class="bi bi-shield-check"></i> FMCSA Information</h6>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="ADD_DATE" title=""></i> Add Date</span>
                        <span class="detail-value">${record.ADD_DATE || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="OIC_STATE" title=""></i> OIC State</span>
                        <span class="detail-value">${record.OIC_STATE || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="NBR_POWER_UNIT" title=""></i> Power Units</span>
                        <span class="detail-value">${record.NBR_POWER_UNIT || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="DRIVER_TOTAL" title=""></i> Drivers</span>
                        <span class="detail-value">${record.DRIVER_TOTAL || 'N/A'}</span>
                    </div>
                </div>
                
                <div class="expandable-section">
                    <h6><i class="bi bi-speedometer2"></i> VMT Information</h6>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="RECENT_MILEAGE" title=""></i> Recent Mileage</span>
                        <span class="detail-value">${record.RECENT_MILEAGE || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="RECENT_MILEAGE_YEAR" title=""></i> Recent Mileage Year</span>
                        <span class="detail-value">${record.RECENT_MILEAGE_YEAR || 'N/A'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="VMT_SOURCE_ID" title=""></i> VMT Source ID</span>
                        <span class="detail-value">${record.VMT_SOURCE_ID || 'N/A'}</span>
                    </div>
                </div>
                
                <div class="expandable-section">
                    <h6><i class="bi bi-list-check"></i> Other Classifications 1</h6>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="PRIVATE_ONLY" title=""></i> Private Only</span>
                        <span class="detail-value">${getBooleanBadge(record.PRIVATE_ONLY)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="AUTHORIZED_FOR_HIRE" title=""></i> Authorized For Hire</span>
                        <span class="detail-value">${getBooleanBadge(record.AUTHORIZED_FOR_HIRE)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="EXEMPT_FOR_HIRE" title=""></i> Exempt For Hire</span>
                        <span class="detail-value">${getBooleanBadge(record.EXEMPT_FOR_HIRE)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="PRIVATE_PROPERTY" title=""></i> Private Property</span>
                        <span class="detail-value">${getBooleanBadge(record.PRIVATE_PROPERTY)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="PRIVATE_PASSENGER_BUSINESS" title=""></i> Private Passenger Business</span>
                        <span class="detail-value">${getBooleanBadge(record.PRIVATE_PASSENGER_BUSINESS)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="PRIVATE_PASSENGER_NONBUSINESS" title=""></i> Private Passenger Non-Business</span>
                        <span class="detail-value">${getBooleanBadge(record.PRIVATE_PASSENGER_NONBUSINESS)}</span>
                    </div>
                </div>
                
                <div class="expandable-section">
                    <h6><i class="bi bi-list-check"></i> Other Classifications 2</h6>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="MIGRANT" title=""></i> Migrant</span>
                        <span class="detail-value">${getBooleanBadge(record.MIGRANT)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="US_MAIL" title=""></i> US Mail</span>
                        <span class="detail-value">${getBooleanBadge(record.US_MAIL)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="FEDERAL_GOVERNMENT" title=""></i> Federal Government</span>
                        <span class="detail-value">${getBooleanBadge(record.FEDERAL_GOVERNMENT)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="STATE_GOVERNMENT" title=""></i> State Government</span>
                        <span class="detail-value">${getBooleanBadge(record.STATE_GOVERNMENT)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="LOCAL_GOVERNMENT" title=""></i> Local Government</span>
                        <span class="detail-value">${getBooleanBadge(record.LOCAL_GOVERNMENT)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="INDIAN_TRIBE" title=""></i> Indian Tribe</span>
                        <span class="detail-value">${getBooleanBadge(record.INDIAN_TRIBE)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label"><i class="bi bi-question-circle help-text" data-field="OP_OTHER" title=""></i> OP Other</span>
                        <span class="detail-value">${getBooleanBadge(record.OP_OTHER)}</span>
                    </div>
                </div>
            </div>
        </td>
    `;
}

// Get boolean badge
function getBooleanBadge(value) {
    if (!value || value.trim() === '') {
        return '<span class="boolean-badge empty">N/A</span>';
    }
    
    const isYes = value.toUpperCase() === 'Y';
    const badgeClass = isYes ? 'yes' : 'no';
    const text = isYes ? 'Yes' : 'No';
    
    return `<span class="boolean-badge ${badgeClass}">${text}</span>`;
}

// Apply filters
async function applyFilters() {
    const companyFilter = document.getElementById('companyFilter').value.trim();
    const cityFilter = document.getElementById('cityFilter').value.trim();
    const stateFilter = document.getElementById('stateFilter').value.trim();
    const powerUnitsStartFilter = document.getElementById('powerUnitsStartFilter').value.trim();
    const powerUnitsEndFilter = document.getElementById('powerUnitsEndFilter').value.trim();
    
    const filters = {};
    
    if (companyFilter) {
        filters.COMPANY_SEARCH = companyFilter;
    }
    if (cityFilter) {
        filters.CITY_SEARCH = cityFilter;
    }
    if (stateFilter) {
        filters.STATE_SEARCH = stateFilter;
    }
    if (powerUnitsStartFilter || powerUnitsEndFilter) {
        filters.NBR_POWER_UNIT_RANGE = {
            start: powerUnitsStartFilter || null,
            end: powerUnitsEndFilter || null
        };
    }
    
    try {
        showLoading(true);
        const response = await fetch('/api/filters', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(filters)
        });
        
        const result = await response.json();
        updateFoundResults(result.total);
        
        // Reset and reload data
        currentPage = 0;
        loadData(true);
        
    } catch (error) {
        console.error('Error applying filters:', error);
        showError('Failed to apply filters. Please try again.');
    } finally {
        showLoading(false);
    }
}

// Clear all filters
function clearFilters() {
    document.getElementById('companyFilter').value = '';
    document.getElementById('cityFilter').value = '';
    document.getElementById('stateFilter').value = '';
    document.getElementById('powerUnitsStartFilter').value = '';
    document.getElementById('powerUnitsEndFilter').value = '';
    applyFilters();
}

// Update total records display
function updateTotalRecords(total) {
    document.getElementById('totalRecords').textContent = total.toLocaleString();
}

// Update found results display
function updateFoundResults(total) {
    document.getElementById('foundResults').textContent = total.toLocaleString();
}

// Update stats
function updateStats() {
    const sortText = `${currentSortBy.replace('_', ' ')} (${currentSortOrder === 'asc' ? 'Ascending' : 'Descending'})`;
    document.getElementById('sortInfo').textContent = sortText;
    document.getElementById('lastUpdated').textContent = 'Just now';
}

// Show/hide loading spinner
function showLoading(show) {
    const spinner = document.getElementById('loadingSpinner');
    if (show) {
        spinner.classList.remove('d-none');
    } else {
        spinner.classList.add('d-none');
    }
}

// Show error message
function showError(message) {
    // Create a simple alert for now
    alert(message);
}

// Export functionality
async function exportData() {
    const foundResults = parseInt(document.getElementById('foundResults').textContent);
    console.log('foundResults', foundResults);
    if (!foundResults || foundResults === 0) {
        showToast('error', 'Export Error', 'Please apply some filters before exporting. No data to export.');
        return;
    }
    
    try {
        // Get current filters
        const companyFilter = document.getElementById('companyFilter').value.trim();
        const cityFilter = document.getElementById('cityFilter').value.trim();
        const stateFilter = document.getElementById('stateFilter').value.trim();
        const powerUnitsStartFilter = document.getElementById('powerUnitsStartFilter').value.trim();
        const powerUnitsEndFilter = document.getElementById('powerUnitsEndFilter').value.trim();
        
        const filters = {};
        
        if (companyFilter) {
            filters.COMPANY_SEARCH = companyFilter;
        }
        if (cityFilter) {
            filters.CITY_SEARCH = cityFilter;
        }
        if (stateFilter) {
            filters.STATE_SEARCH = stateFilter;
        }
        if (powerUnitsStartFilter || powerUnitsEndFilter) {
            filters.NBR_POWER_UNIT_RANGE = {
                start: powerUnitsStartFilter || null,
                end: powerUnitsEndFilter || null
            };
        }
        
        // Start export job
        const response = await fetch('/api/export', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                filters: filters,
                sortBy: currentSortBy,
                sortOrder: currentSortOrder
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            exportJobId = result.jobId;
            showToast('info', 'Export Queued', `Export job started. Processing ${foundResults.toLocaleString()} records...`);
            showExportProgress();
            startExportPolling();
        } else {
            showToast('error', 'Export Error', result.message || 'Failed to start export job.');
        }
        
    } catch (error) {
        console.error('Export error:', error);
        showToast('error', 'Export Error', 'Failed to start export. Please try again.');
    }
}

function showExportProgress() {
    document.getElementById('exportProgress').classList.remove('d-none');
    document.getElementById('exportProgressText').textContent = 'Starting export job...';
    document.getElementById('exportProgressBar').style.width = '0%';
}

function hideExportProgress() {
    document.getElementById('exportProgress').classList.add('d-none');
}

function updateExportProgress(progress, text) {
    document.getElementById('exportProgressBar').style.width = `${progress}%`;
    document.getElementById('exportProgressText').textContent = text;
}

function startExportPolling() {
    if (exportPollingInterval) {
        clearInterval(exportPollingInterval);
    }
    
    exportPollingInterval = setInterval(async () => {
        if (!exportJobId) {
            clearInterval(exportPollingInterval);
            return;
        }
        
        try {
            const response = await fetch(`/api/export/status/${exportJobId}`);
            const result = await response.json();
            
            if (result.status === 'completed') {
                clearInterval(exportPollingInterval);
                const completedJobId = exportJobId; // Store the job ID before clearing
                exportJobId = null;
                hideExportProgress();
                showToast('success', 'Export Complete', 'Your data has been exported successfully!');
                
                // Download the file
                const downloadResponse = await fetch(`/api/export/download/${completedJobId}`);
                const blob = await downloadResponse.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `fmcsa_export_${new Date().toISOString().split('T')[0]}.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
                
            } else if (result.status === 'failed') {
                clearInterval(exportPollingInterval);
                exportJobId = null;
                hideExportProgress();
                showToast('error', 'Export Failed', result.message || 'Export job failed.');
                
            } else if (result.status === 'processing') {
                const progress = Math.round((result.processed / result.total) * 100);
                const text = `Processing ${result.processed.toLocaleString()} of ${result.total.toLocaleString()} records...`;
                updateExportProgress(progress, text);
            }
            
        } catch (error) {
            console.error('Export polling error:', error);
            clearInterval(exportPollingInterval);
            exportJobId = null;
            hideExportProgress();
            showToast('error', 'Export Error', 'Failed to check export status.');
        }
    }, 2000); // Poll every 2 seconds
}

// Toast notification system
function showToast(type, title, message) {
    const toastContainer = document.getElementById('toastContainer');
    const toastId = 'toast-' + Date.now();
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.id = toastId;
    
    const icon = type === 'success' ? 'bi-check-circle' : 
                 type === 'error' ? 'bi-x-circle' : 'bi-info-circle';
    
    toast.innerHTML = `
        <div class="toast-header">
            <div class="toast-title">
                <i class="bi ${icon}"></i>
                ${title}
            </div>
            <button type="button" class="btn-close" onclick="removeToast('${toastId}')"></button>
        </div>
        <div class="toast-body">
            ${message}
        </div>
    `;
    
    toastContainer.appendChild(toast);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
        removeToast(toastId);
    }, 5000);
}

function removeToast(toastId) {
    const toast = document.getElementById(toastId);
    if (toast) {
        toast.remove();
    }
}
