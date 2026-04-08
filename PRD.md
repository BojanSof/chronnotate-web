# Product Requirements Document (PRD): Web-Based Sensor Data Labeler

## 1. Project Overview
**Objective:** Build a purely frontend web application that allows users to upload, visualize, interactively annotate, and edit time-series sensor data from CSV files.
**Deployment:** Static hosting via GitHub Pages.

## 2. User Flow
1. User opens the web app and uploads a CSV file.
2. User configures CSV parsing, skipping header or metadata rows if necessary.
3. User maps specific columns to application functions (e.g., selecting the "Time" column and the "Existing Labels" column).
4. Application automatically loads and renders any existing labels found in the mapped label column.
5. User selects which sensor signals to visualize from the left panel.
6. User manages label categories in the bottom panel (adding new classes or using existing ones parsed from the file).
7. User navigates the timeline, zooming and panning to find specific events.
8. User interactively adds, resizes, or removes label segments on the main plot.
9. User exports the updated labels to a structured CSV or JSON file.

## 3. Core Features

### Data Ingestion and Configuration
* Local file upload for CSV format.
* Configurable input to skip a specified number of initial rows to bypass metadata.
* Column mapping interface to define the Time/X-Axis column.
* Column mapping interface to define the "Label" column.
* Automatic parsing and loading of existing label segments onto the timeline and main plot if a label column is mapped.

### Left Panel (Signal Selector)
* Scrollable list of available signals parsed from the CSV headers.
* Visual legend for each signal featuring a color rectangle and line style indicator.
* Toggle buttons or drag-and-drop functionality to add/remove signals from the main plot area.

### Main Plot Area
* Interactive time-series line chart rendering selected signals.
* Canvas interactions including scrolling to pan through time, zooming in and out, and independent stretching of X and Y axes.
* Dedicated "Label Mode" toggle.
* Left-click and drag functionality across the X-axis to create a highlighted, transparent area representing a new label segment.
* Click and drag functionality on the left and right edges of existing label segments to resize them.
* Right-click functionality on an existing label segment to delete it.

### Synchronized Timeline Plot (Mini-map)
* Positioned directly below the main plot.
* Displays a completely zoomed-out overview of the entire dataset.
* Contains an interactive brush/slider window that controls and synchronizes with the viewport of the Main Plot.
* Renders miniature visual representations of all label segments to provide global context.

### Bottom Panel (Label Management)
* List of active label categories with assigned distinct colors.
* `+ Add` button to create a new, custom label class.
* `- Remove` button to delete a label class entirely.
* Clickable label items that set the selected class as the active tool for drawing on the main plot.

## 4. Recommended Technical Enhancements

### Export Functionality
* "Export Labels" button that downloads a CSV or JSON file.
* Exported data must include start time, end time, and label name for each segment.

### Quality of Life UI/UX
* Keyboard shortcuts for repetitive tasks (e.g., `Space` to toggle pan/label mode, number keys to switch active label classes, `Delete` to remove selected segments).
* Local storage persistence to auto-save the current labeling state and CSV metadata, preventing data loss on accidental page refreshes.

### Performance Optimization
* Implementation of a lightweight data downsampling algorithm (like Largest Triangle Three Buckets - LTTB) for the timeline plot to maintain UI responsiveness with large datasets.

## 5. Recommended Tech Stack
* **Framework:** React (Vite) or Vue 3.
* **Charting Library:** Apache ECharts (Recommended due to native support for synchronized dataZoom sliders, brush selections, and custom graphic drawing for draggable labels).
* **CSV Parsing:** PapaParse.
* **Styling:** Tailwind CSS.