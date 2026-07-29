package main

import (
	"encoding/json"
	"net/http"
	"strconv"

	"system-monitor/tcp_server/database"

	"github.com/xuri/excelize/v2"
)

// what the frontend sends us - which server this is for (used in the filename)
// and the already-filtered metrics (respecting whatever time range is selected)
type exportRequest struct {
	Server  string            `json:"server"`
	Metrics []database.Metric `json:"metrics"`
}

// builds an .xlsx file with one sheet per metric (CPU/Memory/Disk) plus a
// combined sheet, each with its own chart, and streams it back as a download
func exportHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req exportRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}

	f := excelize.NewFile() // new empty workbook in memory - nothing written to disk

	// metrics arrive newest-first (same order as the table) - flip to oldest-first
	// so charts read left-to-right chronologically, same reasoning as chartData
	// on the frontend
	ordered := make([]database.Metric, len(req.Metrics))
	for i, m := range req.Metrics {
		ordered[len(req.Metrics)-1-i] = m
	}

	// one sheet per single metric, reusing the same writer function with a
	// different "which field do I read" function each time
	writeMetricSheet(f, "CPU", ordered, func(m database.Metric) float64 { return m.CPUUsage })
	writeMetricSheet(f, "Memory", ordered, func(m database.Metric) float64 { return m.MemoryUsage })
	writeMetricSheet(f, "Disk", ordered, func(m database.Metric) float64 { return m.DiskUsage })

	// separate sheet with all three metrics side by side + one combined chart
	writeCombinedSheet(f, "All Usages", ordered)

	f.DeleteSheet("Sheet1") // excelize creates this empty default sheet automatically - remove it

	// make "CPU" the sheet that's active/visible when the file first opens
	idx, _ := f.GetSheetIndex("CPU")
	f.SetActiveSheet(idx)

	// tell the browser this is a downloadable Excel file, not JSON/HTML
	w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	w.Header().Set("Content-Disposition", "attachment; filename=metrics_"+req.Server+".xlsx")

	// writes the file straight into the HTTP response - no temp file on the server
	if err := f.Write(w); err != nil {
		http.Error(w, "failed to generate file", http.StatusInternalServerError)
	}
}

// converts a (column, row) position like (2, 5) into a cell reference like "B5"
func cellAt(col, row int) string {
	cell, _ := excelize.CoordinatesToCellName(col, row)
	return cell
}

// writes one sheet containing ID/Timestamp/<metric>% columns plus a line
// chart for that single metric. valueOf picks which struct field to use,
// so this same function serves CPU, Memory, and Disk without repeating logic
func writeMetricSheet(f *excelize.File, sheetName string, metrics []database.Metric, valueOf func(database.Metric) float64) {
	f.NewSheet(sheetName)

	// row 1 = headers
	headers := []string{"ID", "Timestamp", sheetName + " %"}
	for col, h := range headers {
		f.SetCellValue(sheetName, cellAt(col+1, 1), h)
	}

	// one row per metric reading, starting at row 2
	for i, m := range metrics {
		row := i + 2
		f.SetCellValue(sheetName, cellAt(1, row), m.ID)
		f.SetCellValue(sheetName, cellAt(2, row), m.Timestamp)
		f.SetCellValue(sheetName, cellAt(3, row), valueOf(m))
	}

	lastRow := len(metrics) + 1 // +1 because row 1 is the header, not data

	// cell ranges the chart will actually read from
	catRange := sheetName + "!$B$2:$B$" + strconv.Itoa(lastRow) // timestamp column = X axis
	valRange := sheetName + "!$C$2:$C$" + strconv.Itoa(lastRow) // metric column = the line

	f.AddChart(sheetName, "E2", &excelize.Chart{ // "E2" = where the chart sits, clear of the data columns
		Type: excelize.Line,
		Series: []excelize.ChartSeries{
			{Name: sheetName + " %", Categories: catRange, Values: valRange,
				Marker: excelize.ChartMarker{Symbol: "none"},
				Line:   excelize.LineOptions{Width: 1.0}},
		},
		Title: excelize.ChartTitle{
			Paragraph: []excelize.RichTextRun{{Text: sheetName + " usage over time"}},
		},
	})
}

// writes the "All Usages" sheet - all three metrics as separate columns,
// one chart with three series overlaid (same idea as the "All usages"
// recharts view, just built as native Excel chart series instead)
func writeCombinedSheet(f *excelize.File, sheetName string, metrics []database.Metric) {
	f.NewSheet(sheetName)

	headers := []string{"ID", "Timestamp", "CPU %", "Memory %", "Disk %"}
	for col, h := range headers {
		f.SetCellValue(sheetName, cellAt(col+1, 1), h)
	}

	for i, m := range metrics {
		row := i + 2
		f.SetCellValue(sheetName, cellAt(1, row), m.ID)
		f.SetCellValue(sheetName, cellAt(2, row), m.Timestamp)
		f.SetCellValue(sheetName, cellAt(3, row), m.CPUUsage)
		f.SetCellValue(sheetName, cellAt(4, row), m.MemoryUsage)
		f.SetCellValue(sheetName, cellAt(5, row), m.DiskUsage)
	}

	lastRow := len(metrics) + 1
	quotedSheet := "'" + sheetName + "'" // sheet names containing spaces must be quoted in Excel range formulas
	catRange := quotedSheet + "!$B$2:$B$" + strconv.Itoa(lastRow)

	f.AddChart(sheetName, "G2", &excelize.Chart{
		Type: excelize.Line,
		Series: []excelize.ChartSeries{
			{Name: "CPU %", Categories: catRange, Values: quotedSheet + "!$C$2:$C$" + strconv.Itoa(lastRow),
				Marker: excelize.ChartMarker{Symbol: "none"},
				Line:   excelize.LineOptions{Width: 1.0}},
			{Name: "Memory %", Categories: catRange, Values: quotedSheet + "!$D$2:$D$" + strconv.Itoa(lastRow),
				Marker: excelize.ChartMarker{Symbol: "none"},
				Line:   excelize.LineOptions{Width: 1.0}},
			{Name: "Disk %", Categories: catRange, Values: quotedSheet + "!$E$2:$E$" + strconv.Itoa(lastRow),
				Marker: excelize.ChartMarker{Symbol: "none"},
				Line:   excelize.LineOptions{Width: 1.0}},
		},
		Title: excelize.ChartTitle{
			Paragraph: []excelize.RichTextRun{{Text: "All usages over time"}},
		},
	})
}
