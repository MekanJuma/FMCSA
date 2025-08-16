# FMCSA Data Web UI

A modern, interactive web application for viewing and analyzing FMCSA (Federal Motor Carrier Safety Administration) Comprehensive Safety Analysis (CSA) 2010 data. This application provides efficient data exploration, filtering, and export capabilities for over 2 million motor carrier records.

## 🚀 Features

### 📊 Data Visualization
- **Interactive Data Table**: Sortable and expandable table with infinite scroll
- **Real-time Filtering**: Multi-column search across company names, cities, and states
- **Power Units Range Filter**: Numeric range filtering for power units
- **Responsive Design**: Modern UI with Bootstrap 5 and custom styling

### 🔍 Advanced Filtering
- **Company Search**: Search across Legal Name and DBA Name
- **Location Search**: Search across Physical and Mailing addresses
- **Power Units Range**: Filter by minimum and maximum power units
- **Real-time Results**: Instant filtering with live result counts

### 📈 Data Export
- **Background Processing**: Efficient chunked data processing
- **Progress Tracking**: Real-time progress bar and status updates
- **CSV Export**: Complete dataset export with all columns
- **Memory Efficient**: Handles large datasets without memory issues

### 🎨 User Experience
- **Row Expansion**: Detailed view of carrier information in expandable cards
- **Help Text**: Tooltips with field descriptions from metadata
- **Toast Notifications**: User-friendly status messages
- **Loading States**: Visual feedback during data operations

## 🛠️ Technology Stack

### Backend
- **Node.js**: Server runtime environment
- **Express.js**: Web application framework
- **DuckDB**: High-performance analytical database
- **CSV Processing**: Efficient handling of large CSV files

### Frontend
- **HTML5/CSS3**: Modern web standards
- **JavaScript (ES6+)**: Client-side functionality
- **Bootstrap 5**: Responsive UI framework
- **Bootstrap Icons**: Icon library

### Data Processing
- **Chunked Processing**: Memory-efficient data handling
- **Background Jobs**: Non-blocking export operations
- **Real-time Updates**: Live progress tracking

## 📁 Project Structure

```
FMCSA/
├── data/
│   ├── clean/
│   │   ├── FMCSA_CENSUS1_2025Jul.csv    # Main data file (2M+ records)
│   │   └── FMCSA_Metadata.csv           # Column descriptions
│   ├── FMCSA_CENSUS1_2025Jul.txt
│   └── ReadMe_Census.txt
├── WebUI/
│   ├── public/
│   │   ├── index.html                   # Main application page
│   │   ├── styles.css                   # Custom styling
│   │   └── script.js                    # Frontend logic
│   ├── server.js                        # Backend server
│   ├── package.json                     # Dependencies
│   └── README.md                        # Web UI documentation
├── main.py                              # Python utilities
├── meta.py                              # Metadata definitions
└── README.md                            # Project overview
```

## 🚀 Quick Start

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn package manager

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/MekanJuma/FMCSA-Data-Web-UI.git
   cd FMCSA-Data-Web-UI
   ```

2. **Navigate to Web UI directory**
   ```bash
   cd WebUI
   ```

3. **Install dependencies**
   ```bash
   npm install
   ```

4. **Start the development server**
   ```bash
   npm run dev
   ```

5. **Access the application**
   Open your browser and navigate to `http://localhost:3000`

## 📊 Data Overview

The application works with FMCSA Comprehensive Safety Analysis (CSA) 2010 data from July 25, 2025, containing:

- **2,082,006 records** of motor carriers
- **Interstate, Intrastate Hazmat, and Intrastate Non-Hazmat** carriers
- **Comprehensive carrier information** including:
  - Company details (DOT Number, Legal Name, DBA Name)
  - Contact information (Phone, Fax, Email)
  - Physical and mailing addresses
  - Operational classifications
  - Safety and compliance data

## 🔧 API Endpoints

### Data Endpoints
- `GET /api/data` - Get paginated data with filters
- `POST /api/filters` - Apply filters to data
- `GET /api/record/:dotNumber` - Get single record details
- `GET /api/metadata` - Get column descriptions

### Export Endpoints
- `POST /api/export` - Start export job
- `GET /api/export/status/:jobId` - Check export progress
- `GET /api/export/download/:jobId` - Download completed export

## 🎯 Key Features Explained

### Infinite Scroll
- Loads data in chunks of 100 records
- Automatic loading as user scrolls
- Memory-efficient pagination

### Advanced Filtering
- **Multi-column search**: Search across multiple related fields
- **Range filtering**: Numeric range support for power units
- **Real-time validation**: Ensures filters are applied before export

### Export System
- **Background processing**: Non-blocking export operations
- **Progress tracking**: Real-time progress updates
- **Memory efficient**: Chunked processing prevents memory issues
- **Auto-download**: Automatic file download when complete

### Row Expansion
- **Detailed view**: Comprehensive carrier information
- **Organized sections**: Company, address, compliance data
- **Help text**: Field descriptions from metadata
- **Boolean badges**: Visual indicators for classification fields

## 🎨 UI/UX Features

### Modern Design
- **Gradient backgrounds**: Professional visual appeal
- **Card-based layout**: Organized information display
- **Responsive design**: Works on all screen sizes
- **Smooth animations**: Enhanced user experience

### Interactive Elements
- **Hover effects**: Visual feedback on interactions
- **Loading states**: Clear indication of processing
- **Toast notifications**: User-friendly status messages
- **Progress indicators**: Real-time operation feedback

## 🔒 Performance Optimizations

### Memory Management
- **Chunked processing**: Prevents memory overflow
- **Streaming data**: Efficient data handling
- **Background jobs**: Non-blocking operations
- **Auto-cleanup**: Removes old export jobs

### Database Optimization
- **DuckDB integration**: High-performance analytical queries
- **Indexed queries**: Fast data retrieval
- **Parameterized queries**: SQL injection protection
- **Efficient filtering**: Optimized WHERE clauses

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- **FMCSA**: For providing the comprehensive motor carrier data
- **DuckDB**: For high-performance analytical database capabilities
- **Bootstrap**: For the responsive UI framework
- **Node.js Community**: For the robust server-side platform

## 📞 Support

For questions, issues, or contributions, please:
- Open an issue on GitHub
- Contact the development team
- Check the documentation for common solutions

---

**Built with ❤️ for efficient FMCSA data analysis and exploration**
