let timetableData = {};
let teachersList = [];
let periodsList = [];
let daysList = [];
let originalTimetableData = {};
let teacherSubjectsMap = {};

// Handle CSV file upload
document.getElementById("csvFile").addEventListener("change", function(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const csvText = e.target.result;
        parseCSV(csvText);
    };
    reader.readAsText(file);
});

function parseCSV(csvText) {
    const lines = csvText.split("\n");
    const headers = lines[0].split(",").map(h => h.trim());
    
    teachersList = [];
    timetableData = {};
    teacherSubjectsMap = {};
    
    periodsList = headers.slice(1);
    
    const daysSet = new Set();
    periodsList.forEach(period => {
        const day = period.split(" ")[0];
        daysSet.add(day);
    });
    daysList = Array.from(daysSet);
    
    // First pass: collect all teachers
    for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === "") continue;
        const columns = lines[i].split(",").map(c => c.trim());
        const teacherName = columns[0];
        teachersList.push(teacherName);
        teacherSubjectsMap[teacherName] = new Set();
    }
    
    // Second pass: build timetable and subject mapping
    for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === "") continue;
        
        const columns = lines[i].split(",").map(c => c.trim());
        const teacherName = columns[0];
        
        for (let j = 1; j < columns.length; j++) {
            const periodName = headers[j];
            const subject = columns[j];
            
            if (!timetableData[periodName]) {
                timetableData[periodName] = {};
            }
            timetableData[periodName][teacherName] = subject;
            
            if (subject !== "Free") {
                teacherSubjectsMap[teacherName].add(subject);
            }
        }
    }
    
    originalTimetableData = JSON.parse(JSON.stringify(timetableData));
    
    populateDropdowns();
    
    document.getElementById("controls").style.display = "block";
    document.getElementById("loadingMsg").innerHTML = "✅ CSV loaded successfully!";
    document.getElementById("loadingMsg").style.color = "green";
}

function populateDropdowns() {
    const daySelect = document.getElementById("daySelect");
    daySelect.innerHTML = "";
    daysList.forEach(day => {
        const option = document.createElement("option");
        option.value = day;
        option.textContent = day;
        daySelect.appendChild(option);
    });
    
    const teacherSelect = document.getElementById("absentTeacher");
    teacherSelect.innerHTML = "";
    teachersList.forEach(teacher => {
        const option = document.createElement("option");
        option.value = teacher;
        option.textContent = teacher;
        teacherSelect.appendChild(option);
    });
    
    updatePeriodDropdown();
    daySelect.addEventListener("change", updatePeriodDropdown);
    
    const radioButtons = document.querySelectorAll('input[name="assignmentType"]');
    radioButtons.forEach(radio => {
        radio.addEventListener("change", function() {
            const periodDiv = document.getElementById("periodDiv");
            if (this.value === "singlePeriod") {
                periodDiv.style.display = "block";
            } else {
                periodDiv.style.display = "none";
            }
        });
    });
}

function updatePeriodDropdown() {
    const selectedDay = document.getElementById("daySelect").value;
    const periodSelect = document.getElementById("periodSelect");
    periodSelect.innerHTML = "";
    
    const filteredPeriods = periodsList.filter(p => p.startsWith(selectedDay));
    
    filteredPeriods.forEach(period => {
        const option = document.createElement("option");
        option.value = period;
        option.textContent = period;
        periodSelect.appendChild(option);
    });
}

function getSkippedTeachers() {
    const skipInput = document.getElementById("skipTeachers").value;
    if (!skipInput.trim()) return [];
    return skipInput.split(",").map(t => t.trim());
}

function canTeacherTeachSubject(teacherName, subjectToTeach) {
    const teacherSubjects = teacherSubjectsMap[teacherName];
    if (!teacherSubjects || teacherSubjects.size === 0) return false;
    
    const subjectKeyword = subjectToTeach.split(" ")[1] || subjectToTeach;
    
    for (let taughtSubject of teacherSubjects) {
        const taughtKeyword = taughtSubject.split(" ")[1] || taughtSubject;
        if (taughtKeyword.toLowerCase() === subjectKeyword.toLowerCase()) {
            return true;
        }
    }
    return false;
}

function findAvailableTeachers(periodData, absentTeacher, requiredSubject) {
    const skippedTeachers = getSkippedTeachers();
    let available = [];
    
    for (let teacher in periodData) {
        if (teacher !== absentTeacher && 
            !skippedTeachers.includes(teacher) && 
            periodData[teacher] === "Free") {
            const canTeach = canTeacherTeachSubject(teacher, requiredSubject);
            available.push({
                name: teacher,
                canTeach: canTeach
            });
        }
    }
    
    available.sort((a, b) => (b.canTeach ? 1 : 0) - (a.canTeach ? 1 : 0));
    return available;
}

document.getElementById("findFreeBtn").addEventListener("click", function() {
    const selectedDay = document.getElementById("daySelect").value;
    const absentTeacher = document.getElementById("absentTeacher").value;
    const assignmentType = document.querySelector('input[name="assignmentType"]:checked').value;
    const selectedPeriod = document.getElementById("periodSelect").value;
    
    timetableData = JSON.parse(JSON.stringify(originalTimetableData));
    
    if (assignmentType === "fullDay") {
        handleFullDayAssignment(selectedDay, absentTeacher);
    } else {
        handleSinglePeriodAssignment(selectedDay, absentTeacher, selectedPeriod);
    }
});

function handleFullDayAssignment(selectedDay, absentTeacher) {
    const dayPeriods = periodsList.filter(p => p.startsWith(selectedDay));
    let fixturePlan = [];
    
    for (let period of dayPeriods) {
        const periodData = timetableData[period];
        const absentTeacherClass = periodData[absentTeacher];
        
        if (absentTeacherClass === "Free") {
            fixturePlan.push({
                period: period,
                subject: "Free",
                status: "no_action",
                assignedTo: null,
                availableTeachers: []
            });
            continue;
        }
        
        const availableTeachers = findAvailableTeachers(periodData, absentTeacher, absentTeacherClass);
        
        fixturePlan.push({
            period: period,
            subject: absentTeacherClass,
            assignedTo: availableTeachers.length > 0 ? availableTeachers[0].name : null,
            availableTeachers: availableTeachers,
            status: availableTeachers.length > 0 ? "pending" : "unavailable"
        });
    }
    
    displayFullDayWithManualSelection(fixturePlan, absentTeacher, selectedDay);
}

function displayFullDayWithManualSelection(fixturePlan, absentTeacher, selectedDay) {
    let html = `<div id="printableArea" style="padding: 20px;">`;
    html += `<h2 style="text-align: center;">📅 FULL DAY FIXTURE PLAN</h2>`;
    html += `<hr>`;
    html += `<p><strong>Absent Teacher:</strong> ${absentTeacher}</p>`;
    html += `<p><strong>Day:</strong> ${selectedDay}</p>`;
    html += `<p><strong>Generated on:</strong> ${new Date().toLocaleString()}</p>`;
    html += `<p><strong style="color: #28a745;">✓ Qualified teacher</strong> (teaches this subject in regular timetable)</p>`;
    html += `<p><strong style="color: #ff9800;">⚠️ Available teacher</strong> (free but doesn't usually teach this subject)</p>`;
    html += `<hr>`;
    html += `<form id="fixtureForm">`;
    html += `<table border="1" style="width:100%; border-collapse: collapse;">`;
    html += `<tr style="background: #007bff; color: white;">
                <th style="padding: 8px;">Period</th>
                <th style="padding: 8px;">Subject/Class</th>
                <th style="padding: 8px;">Select Teacher to Assign</th>
                <th style="padding: 8px;">Status</th>
               </tr>`;
    
    for (let i = 0; i < fixturePlan.length; i++) {
        const item = fixturePlan[i];
        let bgColor = item.status === "no_action" ? "#d4edda" : (item.status === "unavailable" ? "#f8d7da" : "#fff3cd");
        
        html += `<tr style="background: ${bgColor};">`;
        html += `<td style="padding: 8px;">${item.period}</td>`;
        html += `<td style="padding: 8px;">${item.subject}</td>`;
        
        if (item.status === "no_action") {
            html += `<td style="padding: 8px;">-</td>`;
            html += `<td style="padding: 8px;">✅ No action needed (teacher was free)</td>`;
        } else if (item.status === "unavailable") {
            html += `<td style="padding: 8px; color: red;">No teachers available</td>`;
            html += `<td style="padding: 8px;">❌ Cannot assign</td>`;
        } else {
            html += `<td style="padding: 8px;">`;
            html += `<select id="select_${i}" data-period="${item.period}" data-subject="${item.subject}" style="width: 100%; padding: 5px;">`;
            html += `<option value="">-- Select a teacher --</option>`;
            
            for (let teacher of item.availableTeachers) {
                const qualifiedMark = teacher.canTeach ? "✓ " : "⚠️ ";
                html += `<option value="${teacher.name}" data-qualified="${teacher.canTeach}">${qualifiedMark}${teacher.name}</option>`;
            }
            
            html += `</select>`;
            html += `</td>`;
            html += `<td id="status_${i}" style="padding: 8px;">⏳ Waiting for selection</td>`;
        }
        
        html += `</tr>`;
    }
    
    html += `</table>`;
    html += `<div style="margin-top: 20px;">`;
    html += `<button type="button" id="confirmAllBtn" style="background: #28a745; padding: 10px 20px;">✅ Confirm All Selections</button>`;
    html += `</div>`;
    html += `</form>`;
    html += `</div>`;
    
    html += `<div style="margin-top: 20px;" class="no-print">`;
    html += `<button onclick="window.print()" style="background: #28a745; padding: 10px 20px; margin-right: 10px;">🖨️ Print</button>`;
    html += `<button onclick="exportToPDF()" style="background: #dc3545; padding: 10px 20px;">📄 Export to PDF</button>`;
    html += `<button onclick="location.reload()" style="background: #6c757d; padding: 10px 20px; margin-left: 10px;">🔄 New Assignment</button>`;
    html += `</div>`;
    
    document.getElementById("result").innerHTML = html;
    
    window.currentFixtureData = fixturePlan;
    window.absentTeacherName = absentTeacher;
    window.selectedDayName = selectedDay;
    
    for (let i = 0; i < fixturePlan.length; i++) {
        const selectEl = document.getElementById(`select_${i}`);
        if (selectEl) {
            selectEl.addEventListener("change", function() {
                const selectedTeacher = this.value;
                const statusSpan = document.getElementById(`status_${i}`);
                if (selectedTeacher) {
                    const option = this.options[this.selectedIndex];
                    const isQualified = option.getAttribute("data-qualified") === "true";
                    const qualifiedText = isQualified ? "✓ Qualified" : "⚠️ Not specialized";
                    statusSpan.innerHTML = `✅ Assigned to ${selectedTeacher} (${qualifiedText})`;
                    statusSpan.style.color = "green";
                } else {
                    statusSpan.innerHTML = "⏳ Waiting for selection";
                    statusSpan.style.color = "orange";
                }
            });
        }
    }
    
    const confirmBtn = document.getElementById("confirmAllBtn");
    if (confirmBtn) {
        confirmBtn.addEventListener("click", function() {
            confirmAllAssignments();
        });
    }
}

function confirmAllAssignments() {
    let assignments = [];
    let allAssigned = true;
    
    // Collect all selected assignments
    for (let i = 0; i < window.currentFixtureData.length; i++) {
        const selectEl = document.getElementById(`select_${i}`);
        if (selectEl && selectEl.value) {
            assignments.push({
                period: window.currentFixtureData[i].period,
                subject: window.currentFixtureData[i].subject,
                assignedTo: selectEl.value
            });
        } else if (window.currentFixtureData[i].status !== "no_action" && window.currentFixtureData[i].status !== "unavailable") {
            allAssigned = false;
        }
    }
    
    if (!allAssigned) {
        alert("⚠️ Please select a teacher for all pending periods before confirming.");
        return;
    }
    
    // Build the confirmation HTML with FULL TABLE
    let confirmHtml = `<div id="printableArea" style="padding: 20px; font-family: Arial, sans-serif;">`;
    confirmHtml += `<h2 style="text-align: center; color: #28a745;">✅ FIXTURE CONFIRMED</h2>`;
    confirmHtml += `<hr>`;
    confirmHtml += `<p><strong>Date:</strong> ${new Date().toLocaleString()}</p>`;
    confirmHtml += `<p><strong>Absent Teacher:</strong> ${window.absentTeacherName}</p>`;
    confirmHtml += `<p><strong>Day:</strong> ${window.selectedDayName}</p>`;
    confirmHtml += `<hr>`;
    
    // TABLE WITH ASSIGNMENTS
    confirmHtml += `<h3>📋 Fixture Assignments</h3>`;
    confirmHtml += `<table border="1" style="width:100%; border-collapse: collapse; margin-top: 10px;">`;
    confirmHtml += `<tr style="background: #28a745; color: white;">
                        <th style="padding: 10px; text-align: left;">Period</th>
                        <th style="padding: 10px; text-align: left;">Subject/Class</th>
                        <th style="padding: 10px; text-align: left;">Assigned Teacher</th>
                     </tr>`;
    
    for (let item of assignments) {
        confirmHtml += `<tr>`;
        confirmHtml += `<td style="padding: 8px; border: 1px solid #ddd;">${item.period}</td>`;
        confirmHtml += `<td style="padding: 8px; border: 1px solid #ddd;">${item.subject}</td>`;
        confirmHtml += `<td style="padding: 8px; border: 1px solid #ddd;"><strong>${item.assignedTo}</strong></td>`;
        confirmHtml += `</tr>`;
    }
    
    confirmHtml += `</table>`;
    confirmHtml += `<hr>`;
    confirmHtml += `<p><strong>Instructions:</strong> Please inform all assigned teachers about their coverage.</p>`;
    confirmHtml += `<p style="margin-top: 30px;"><em>Generated by Teacher Fixture Assistant</em></p>`;
    confirmHtml += `</div>`;
    
    confirmHtml += `<div style="margin-top: 20px;" class="no-print">`;
    confirmHtml += `<button onclick="window.print()" style="background: #28a745; padding: 10px 20px; margin-right: 10px;">🖨️ Print</button>`;
    confirmHtml += `<button onclick="exportToPDF()" style="background: #dc3545; padding: 10px 20px;">📄 Export to PDF</button>`;
    confirmHtml += `<button onclick="location.reload()" style="background: #6c757d; padding: 10px 20px; margin-left: 10px;">📋 New Assignment</button>`;
    confirmHtml += `</div>`;
    
    document.getElementById("result").innerHTML = confirmHtml;
}

function handleSinglePeriodAssignment(selectedDay, absentTeacher, selectedPeriod) {
    const periodData = timetableData[selectedPeriod];
    const absentTeacherClass = periodData[absentTeacher];
    
    if (absentTeacherClass === "Free") {
        document.getElementById("result").innerHTML = `
            <div style="background: #d4edda; padding: 15px; border-radius: 8px;">
                ✅ ${absentTeacher} is already free during ${selectedPeriod}. No action needed.
                <br><br><button onclick="location.reload()">🔄 New Assignment</button>
            </div>
        `;
        return;
    }
    
    const availableTeachers = findAvailableTeachers(periodData, absentTeacher, absentTeacherClass);
    
    if (availableTeachers.length > 0) {
        let html = `<div id="printableArea" style="padding: 20px;">`;
        html += `<h2>📌 Single Period Fixture</h2>`;
        html += `<hr>`;
        html += `<p><strong>Day:</strong> ${selectedDay}</p>`;
        html += `<p><strong>Period:</strong> ${selectedPeriod}</p>`;
        html += `<p><strong>Absent Teacher:</strong> ${absentTeacher}</p>`;
        html += `<p><strong>Class to cover:</strong> ${absentTeacherClass}</p>`;
        html += `<hr>`;
        html += `<h4>✅ Available Teachers:</h4>`;
        html += `<select id="selectedTeacher" style="width: 100%; padding: 8px; margin: 10px 0;">`;
        html += `<option value="">-- Select a teacher --</option>`;
        
        for (let teacher of availableTeachers) {
            const matchStatus = teacher.canTeach ? "✓ Qualified (teaches this subject)" : "⚠️ Available (doesn't usually teach this)";
            html += `<option value="${teacher.name}">${teacher.name} (${matchStatus})</option>`;
        }
        
        html += `</select>`;
        html += `<button type="button" id="confirmSingleBtn" style="background: #28a745; padding: 10px 20px;">✅ Confirm Assignment</button>`;
        html += `</div>`;
        html += `<br><button onclick="location.reload()" style="margin-top: 10px;">🔄 Cancel & Start Over</button>`;
        
        document.getElementById("result").innerHTML = html;
        
        document.getElementById("confirmSingleBtn").addEventListener("click", function() {
            const selectedTeacher = document.getElementById("selectedTeacher").value;
            if (!selectedTeacher) {
                alert("Please select a teacher first.");
                return;
            }
            
            let confirmHtml = `<div id="printableArea" style="padding: 20px; font-family: Arial, sans-serif;">`;
            confirmHtml += `<h2 style="color: #28a745;">✅ Assignment Confirmed!</h2>`;
            confirmHtml += `<hr>`;
            confirmHtml += `<p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>`;
            confirmHtml += `<p><strong>Period:</strong> ${selectedPeriod}</p>`;
            confirmHtml += `<p><strong>${selectedTeacher}</strong> will cover <strong>${absentTeacherClass}</strong> for <strong>${absentTeacher}</strong></p>`;
            confirmHtml += `<hr>`;
            confirmHtml += `<p><strong>Note:</strong> Please inform ${selectedTeacher} about this change.</p>`;
            confirmHtml += `<p style="margin-top: 30px;"><em>Generated by Teacher Fixture Assistant</em></p>`;
            confirmHtml += `</div>`;
            confirmHtml += `<div style="margin-top: 20px;" class="no-print">`;
            confirmHtml += `<button onclick="window.print()" style="background: #28a745; padding: 10px 20px; margin-right: 10px;">🖨️ Print</button>`;
            confirmHtml += `<button onclick="exportToPDF()" style="background: #dc3545; padding: 10px 20px;">📄 Export to PDF</button>`;
            confirmHtml += `<button onclick="location.reload()" style="background: #6c757d; padding: 10px 20px; margin-left: 10px;">📋 New Assignment</button>`;
            confirmHtml += `</div>`;
            
            document.getElementById("result").innerHTML = confirmHtml;
        });
    } else {
        document.getElementById("result").innerHTML = `
            <div style="background: #f8d7da; padding: 15px; border-radius: 8px;">
                ❌ No teacher is free during ${selectedPeriod}. 
                Consider using Full Day assignment or removing skipped teachers.
                <br><br><button onclick="location.reload()">🔄 Try Again</button>
            </div>
        `;
    }
}

// SIMPLIFIED PDF Export - Guaranteed to work
window.exportToPDF = function() {
    // Get the content
    const content = document.getElementById("printableArea");
    
    if (!content) {
        alert("No content to export");
        return;
    }
    
    // Open a new window with just the content
    const printWindow = window.open('', '_blank');
    
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Fixture Plan</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    padding: 40px;
                    margin: 0;
                }
                h2 {
                    text-align: center;
                    color: #28a745;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 20px;
                }
                th, td {
                    border: 1px solid #ddd;
                    padding: 10px;
                    text-align: left;
                }
                th {
                    background: #28a745;
                    color: white;
                }
                hr {
                    margin: 20px 0;
                }
                @media print {
                    body {
                        padding: 20px;
                    }
                    button {
                        display: none;
                    }
                }
            </style>
        </head>
        <body>
            ${content.innerHTML}
            <div style="text-align: center; margin-top: 40px;">
                <button onclick="window.print()" style="padding: 10px 20px; background: #28a745; color: white; border: none; cursor: pointer;">
                    🖨️ Print / Save as PDF
                </button>
                <button onclick="window.close()" style="padding: 10px 20px; margin-left: 10px; background: #6c757d; color: white; border: none; cursor: pointer;">
                    ❌ Close
                </button>
            </div>
            <script>
                // Auto-trigger print dialog (optional - remove if you don't want auto print)
                // setTimeout(() => { window.print(); }, 500);
            </script>
        </body>
        </html>
    `);
    
    printWindow.document.close();
};