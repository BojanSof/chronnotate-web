import os

# --- Content for PRD.md ---
prd_content = """# Product Requirements Document (PRD): Web-Based Sensor Data Labeler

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
"""

# --- Content for AGENTS.md ---
agents_content = """# Role and Objective
You are an expert Frontend Web Developer specializing in data visualization. Your task is to build a browser-only, purely frontend application for interactive time-series sensor data labeling. 

# Tech Stack
- Framework: React (TypeScript) via Vite.
- Styling: Tailwind CSS.
- Data Visualization: Apache ECharts (via `echarts-for-react`) or Plotly.js.
- CSV Parsing: PapaParse.
- State Management: Zustand (preferred for lightweight global state) or React Context.

# Architectural Constraints
1. **Frontend Only:** The application MUST NOT rely on any backend framework (Node.js, Python). All data processing, parsing, and state management must happen in the browser.
2. **Performance First:** Sensor data can be large. Use `React.memo`, `useMemo`, and `useCallback` to prevent unnecessary re-renders. Delegate heavy CSV parsing to Web Workers if necessary.
3. **Immutability:** Do not mutate state directly. Use immutable update patterns when adding, removing, or resizing label segments.
4. **Deployability:** The app must be compatible with GitHub Pages static hosting. Ensure routing uses HashRouter or is configured correctly for static deployment.

# Functional Directives
- **Existing Labels:** The CSV parser must allow the user to define a column as the "Label" column. If defined, the app must parse these existing labels, create continuous segments from contiguous identical label rows, and pre-populate the chart and label manager.
- **Exporting:** Must include a function to merge the user-generated label segments back into a downloadable format matching the original timestamps.

# UI / UX Guidelines
- Build a layout resembling a professional IDE: Left sidebar (Signals), Main central area (Plots), Bottom panel (Labels/Timeline).
- Use a dense, desktop-first UI. Interactive charting is the core of this app. 
- Prioritize smooth panning, zooming, and strictly synchronizing the X-axis between the main plot and the timeline mini-map.

# Coding Style
- Write strict TypeScript. Define interfaces for `SensorData`, `LabelCategory`, and `LabelSegment`.
- Write small, composable functional components.
- Keep the charting logic decoupled from the UI logic. Create a dedicated hook (e.g., `useChartState`) to manage chart instances and selections.
- Avoid using `any`. Use `unknown` if the type is truly dynamic.
- Comment complex math or logic, especially regarding pixel-to-time coordinate mapping for the draggable label segments.
"""

def generate_files():
    """Writes the PRD and Agents markdown strings to local files."""
    
    # Write PRD.md
    with open("PRD.md", "w", encoding="utf-8") as prd_file:
        prd_file.write(prd_content.strip())
    print("✅ Successfully generated: PRD.md")

    # Write AGENTS.md
    with open("AGENTS.md", "w", encoding="utf-8") as agents_file:
        agents_file.write(agents_content.strip())
    print("✅ Successfully generated: AGENTS.md")

if __name__ == "__main__":
    try:
        generate_files()
        print("\nAll files are ready for your project repository.")
    except Exception as e:
        print(f"❌ An error occurred: {e}")
