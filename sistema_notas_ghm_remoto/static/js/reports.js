function getSchoolLogoUrl() {
    const headerImg = document.querySelector('header img');
    if (headerImg && headerImg.src && !headerImg.src.includes('unsplash.com')) {
        return headerImg.src;
    }
    return window.location.origin + '/static/img/garcia.jpg';
}

function triggerPrintAfterImagesLoad() {
    const printArea = document.getElementById('print-area');
    const images = Array.from(printArea.querySelectorAll('img'));
    if (images.length === 0) {
        window.print();
        return;
    }

    let loaded = 0;
    const done = () => {
        loaded++;
        if (loaded >= images.length) {
            setTimeout(() => window.print(), 100);
        }
    };

    images.forEach(img => {
        if (img.complete && img.naturalWidth > 0) {
            done();
        } else {
            img.onload = done;
            img.onerror = done;
        }
    });
}

function updateStudentDropdowns() {
    const selector = document.getElementById('student-report-selector');
    if (!selector) return;
    const filtered = getFilteredStudents();

    if (filtered.length === 0) {
        selector.innerHTML = `<option value="">-- No hay alumnos en este curso --</option>`;
        return;
    }

    selector.innerHTML = filtered.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
}

function buildStudentReportHTML(student) {
    const courseObj = GRADES.find(g => g.id === student.grade);
    const courseName = courseObj ? courseObj.name : 'Educación Básica';
    const sem = state.currentSemester || 'S1';
    const semTitle = sem === 'S2' ? '2° Semestre 2026' : '1° Semestre 2026';

    let totalGeneral = 0;
    let numericSubjectsCount = 0;
    let reprobatedCount = 0;

    const subjectsRows = SUBJECTS.map(subj => {
        const subGrades = state.grades[student.id]?.[sem]?.[subj.id] || Array(10).fill(null);
        const avgVal = getStudentSubjectAverage(student.id, subj.id, sem);
        const isConcept = subj.type === 'concept';

        let avgStr = 'S/N';
        let isDeficient = false;

        if (avgVal !== null) {
            avgStr = isConcept ? avgVal : Number(avgVal).toFixed(1);
            if (isConcept) {
                if (avgVal === 'I') { isDeficient = true; reprobatedCount++; }
            } else {
                totalGeneral += Number(avgVal);
                numericSubjectsCount++;
                if (Number(avgVal) < 4.0) { isDeficient = true; reprobatedCount++; }
            }
        }

        const notesHtml = Array(10).fill(0).map((_, i) => {
            const grade = subGrades[i];
            if (grade === null) return `<td class="border border-gray-400 text-center text-gray-300 w-6 h-6">-</td>`;
            const renderVal = isConcept ? grade : Number(grade).toFixed(1);
            const gradeIsDeficient = isConcept ? (grade === 'I') : (grade < 4.0);
            return `<td class="border border-gray-400 text-center font-semibold w-6 h-6 ${gradeIsDeficient ? 'text-red-600 font-bold' : 'text-blue-800'}">${renderVal}</td>`;
        }).join('');

        return `
            <tr class="border-b border-gray-400">
                <td class="border border-gray-400 px-2 py-1.5 font-bold text-gray-800 text-[11px]">${subj.name} ${isConcept ? '<span class="text-[9px] text-gray-400 font-normal">(C)</span>' : ''}</td>
                ${notesHtml}
                <td class="border border-gray-400 text-center font-bold px-1 py-1 text-xs bg-gray-50 ${isDeficient ? 'text-red-600' : 'text-blue-800'}">${avgStr}</td>
            </tr>
        `;
    }).join('');

    const generalAvg = numericSubjectsCount > 0 ? (totalGeneral / numericSubjectsCount) : 0;
    const generalAvgFormated = generalAvg > 0 ? (Math.round(generalAvg * 10) / 10).toFixed(1) : 'S/P';

    const attStats = getStudentAttendanceStats(student, sem);
    const totalLectivos = attStats.total;
    const diasAsistidos = attStats.attended;
    const asistPct = attStats.pct;
    const obsAsistencia = student.attendanceObs?.[sem] || '';

    let situation = "APROBADO";
    let situationClass = "text-emerald-700 bg-emerald-100 border-emerald-500";

    if (asistPct < 85 && totalLectivos > 0) {
        situation = "REPROBADO POR ASISTENCIA";
        situationClass = "text-red-700 bg-red-100 border-red-500";
    } else if (generalAvg < 4.0 && generalAvg > 0) {
        situation = "REPROBADO POR RENDIMIENTO";
        situationClass = "text-red-700 bg-red-100 border-red-500";
    } else if (reprobatedCount >= 3) {
        situation = "REPROBADO (3+ REPROBADAS)";
        situationClass = "text-red-700 bg-red-100 border-red-500";
    } else if (numericSubjectsCount === 0) {
        situation = "PENDIENTE";
        situationClass = "text-yellow-700 bg-yellow-100 border-yellow-500";
    }

    return `
        <div class="border-2 border-double border-gray-400 p-6 bg-white select-none text-black">
            <div class="flex items-center justify-between border-b pb-4 mb-4">
                <div class="flex items-center gap-3">
                    <img src="${getSchoolLogoUrl()}" class="w-12 h-16 object-contain">
                    <div>
                        <h1 class="text-xs font-bold uppercase tracking-wide">Escuela García Hurtado de Mendoza</h1>
                        <p class="text-[9px] text-gray-500 font-semibold uppercase">Osorno • Educación General Básica</p>
                    </div>
                </div>
                <div class="text-right">
                    <h2 class="text-xs font-black tracking-wider">INFORME DE RENDIMIENTO</h2>
                    <p class="text-[9px] text-gray-500 font-bold uppercase">Periodo: ${semTitle}</p>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-2 text-[10px] mb-4 border border-gray-300 p-3 rounded bg-gray-50">
                <div>
                    <p class="text-gray-500 font-medium">Nombre de Alumno: <span class="font-bold text-gray-900 uppercase">${escapeHtml(student.name)}</span></p>
                    <p class="text-gray-500 font-medium mt-1">RUT: <span class="font-bold text-gray-900">${escapeHtml(student.rut)}</span></p>
                </div>
                <div class="text-right">
                    <p class="text-gray-500 font-medium">Establecimiento: <span class="font-bold text-gray-900">Escuela GHM, Osorno</span></p>
                    <p class="text-gray-500 font-medium mt-1">Curso / Nivel: <span class="font-bold text-gray-900">${courseName}</span></p>
                </div>
            </div>

            <div class="overflow-x-auto mb-4">
                <table class="w-full border-collapse text-[10px] text-left border border-gray-400">
                    <thead>
                        <tr class="bg-gray-100 border-b border-gray-400 text-gray-700 uppercase">
                            <th class="border border-gray-400 px-2 py-1 w-44">Asignatura</th>
                            <th colspan="10" class="border border-gray-400 text-center">Calificaciones Parciales</th>
                            <th class="border border-gray-400 text-center w-12">Prom.</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${subjectsRows}
                    </tbody>
                </table>
                <div class="text-[8px] text-gray-400 mt-1">
                    * (C): Asignatura evaluada mediante conceptos cualitativos (MB, B, S, I). No incide en el Promedio General acumulado.
                </div>
            </div>

            <div class="grid grid-cols-3 gap-3 mb-4 text-[10px]">
                <div class="border border-gray-300 p-2 rounded text-center">
                    <span class="text-[8px] uppercase font-bold text-gray-500 block">Promedio Semestral</span>
                    <span class="text-base font-extrabold ${parseFloat(generalAvgFormated) < 4.0 ? 'text-red-600' : 'text-blue-800'} mt-0.5 block">${generalAvgFormated}</span>
                </div>
                <div class="border border-gray-300 p-2 rounded text-center">
                    <span class="text-[8px] uppercase font-bold text-gray-500 block">Asistencia Semestral</span>
                    <span class="text-base font-extrabold ${asistPct < 85 && totalLectivos > 0 ? 'text-red-600' : 'text-emerald-700'} mt-0.5 block">${asistPct}% <span class="text-[8px] font-normal text-gray-400">(${diasAsistidos}/${totalLectivos} d.${attStats.justified > 0 ? ', ' + attStats.justified + ' just.' : ''})</span></span>
                </div>
                <div class="border-2 p-2 rounded text-center flex flex-col justify-center items-center ${situationClass}">
                    <span class="text-[8px] uppercase font-extrabold block tracking-wider opacity-75">Situación</span>
                    <span class="text-[10px] font-black mt-0.5 uppercase">${situation}</span>
                </div>
            </div>

            <div class="border border-gray-300 p-2.5 rounded mb-4 text-[10px]">
                <p class="text-[8px] font-bold uppercase text-gray-400 mb-1">Observaciones / Justificativos del Profesor Jefe:</p>
                ${obsAsistencia ? `<p class="text-[10px] text-gray-800 font-medium py-1">${escapeHtml(obsAsistencia)}</p>` : `<div class="h-8 border-b border-dashed border-gray-300"></div><div class="h-8 border-b border-dashed border-gray-300"></div>`}
            </div>

            <div class="grid grid-cols-2 gap-4 text-center text-[9px] font-bold text-gray-500 mt-8">
                <div>
                    <div class="w-24 mx-auto border-t border-gray-400 pt-0.5 mt-6"></div>
                    <p>Firma Profesor Jefe</p>
                </div>
                <div>
                    <div class="w-24 mx-auto border-t border-gray-400 pt-0.5 mt-6"></div>
                    <p>Dirección / Inspectoría</p>
                </div>
            </div>
        </div>
    `;
}

function generateReport() {
    const reportDiv = document.getElementById('report-view');
    if (!reportDiv) return;
    const studentId = document.getElementById('student-report-selector')?.value;
    const filtered = getFilteredStudents();

    if (!studentId || filtered.length === 0) {
        reportDiv.innerHTML = `
            <div class="py-12 text-center text-gray-400 font-medium">
                <i data-lucide="user" class="w-12 h-12 mx-auto mb-2 text-gray-300"></i>
                <p>Selecciona un alumno para emitir su certificado oficial de notas.</p>
            </div>
        `;
        return;
    }

    const student = state.students.find(s => s.id === studentId);
    if (!student) return;

    reportDiv.innerHTML = buildStudentReportHTML(student);
    lucide.createIcons();
}

function printReport() {
    const studentId = document.getElementById('student-report-selector')?.value;
    if (!studentId) {
        showToast('Selecciona un estudiante primero.', 'error');
        return;
    }
    const student = state.students.find(s => s.id === studentId);
    if (!student) return;

    document.getElementById('print-area').innerHTML = buildStudentReportHTML(student);
    triggerPrintAfterImagesLoad();
}

function printAllStudentReports() {
    const filtered = getFilteredStudents();
    if (filtered.length === 0) {
        showToast('No hay alumnos registrados en este curso.', 'error');
        return;
    }

    document.getElementById('print-area').innerHTML = filtered.map(student => `
        <div class="page-break mb-8">${buildStudentReportHTML(student)}</div>
    `).join('');
    triggerPrintAfterImagesLoad();
}

function printCourseActa() {
    const filtered = getFilteredStudents();
    if (filtered.length === 0) {
        showToast('No hay estudiantes en este curso para generar un acta.', 'error');
        return;
    }

    const courseObj = GRADES.find(g => g.id === state.currentGrade);
    const courseName = courseObj ? courseObj.name : 'Educación Básica';
    const sem = state.currentSemester || 'S1';
    const semLabel = sem === 'S2' ? '2° Semestre 2026' : '1° Semestre 2026';

    const subHeadersHtml = SUBJECTS.map(subj => `
        <th class="border border-gray-400 text-center px-1 py-1 text-[8px] font-bold w-12 bg-gray-100 truncate" title="${subj.name}">${subj.name}</th>
    `).join('');

    const rowsHtml = filtered.map((student, idx) => {
        let totalGeneral = 0;
        let numericSubjectsCount = 0;
        let reprobatedCount = 0;

        const cellsHtml = SUBJECTS.map(subj => {
            const avgVal = getStudentSubjectAverage(student.id, subj.id, sem);
            const isConcept = subj.type === 'concept';

            if (avgVal !== null) {
                if (isConcept) {
                    if (avgVal === 'I') reprobatedCount++;
                    return `<td class="border border-gray-400 text-center font-bold text-[9px] py-1.5 ${avgVal === 'I' ? 'text-red-600 bg-red-50' : 'text-blue-800'}">${avgVal}</td>`;
                } else {
                    totalGeneral += Number(avgVal);
                    numericSubjectsCount++;
                    if (Number(avgVal) < 4.0) reprobatedCount++;
                    return `<td class="border border-gray-400 text-center font-bold text-[9px] py-1.5 ${Number(avgVal) < 4.0 ? 'text-red-600 bg-red-50' : 'text-blue-800'}">${Number(avgVal).toFixed(1)}</td>`;
                }
            }
            return `<td class="border border-gray-400 text-center text-gray-400 py-1.5 font-medium">-</td>`;
        }).join('');

        const generalAvg = numericSubjectsCount > 0 ? (totalGeneral / numericSubjectsCount) : 0;
        const generalAvgFormated = generalAvg > 0 ? (Math.round(generalAvg * 10) / 10).toFixed(1) : '-';

        const attStats = getStudentAttendanceStats(student, sem);
        const asistPct = attStats.pct;

        let situation = "APROBADO";
        let situationColor = "text-emerald-700 font-bold";
        if ((asistPct < 85 && attStats.total > 0) || (generalAvg < 4.0 && generalAvg > 0) || reprobatedCount >= 3) {
            situation = "REPROBADO";
            situationColor = "text-red-600 font-black";
        } else if (numericSubjectsCount === 0) {
            situation = "PENDIENTE";
            situationColor = "text-yellow-600 font-bold";
        }

        return `
            <tr class="border-b border-gray-400">
                <td class="border border-gray-400 text-center px-1 font-bold text-gray-500 text-[8px]">${idx + 1}</td>
                <td class="border border-gray-400 px-2 py-1.5 text-[9px] font-bold text-gray-900 truncate max-w-[130px]" title="${escapeHtml(student.name)}">${escapeHtml(student.name)}</td>
                <td class="border border-gray-400 px-1 py-1.5 text-[8px] text-gray-500 text-center font-mono">${escapeHtml(student.rut)}</td>
                ${cellsHtml}
                <td class="border border-gray-400 text-center font-black text-[10px] bg-blue-50 text-blue-900">${generalAvgFormated}</td>
                <td class="border border-gray-400 text-center font-bold text-[9px] ${asistPct < 85 && attStats.total > 0 ? 'text-red-600 bg-red-50' : 'text-emerald-700'}">${asistPct}%</td>
                <td class="border border-gray-400 text-center text-[8px] ${situationColor} uppercase font-extrabold px-1">${situation}</td>
            </tr>
        `;
    }).join('');

    document.getElementById('print-area').innerHTML = `
        <div class="p-4 bg-white text-black text-xs select-none">
            <div class="flex items-center justify-between border-b border-gray-400 pb-3 mb-4">
                <div class="flex items-center gap-2">
                    <img src="${getSchoolLogoUrl()}" class="w-10 h-14 object-contain">
                    <div>
                        <h1 class="text-xs font-bold uppercase">Escuela García Hurtado de Mendoza</h1>
                        <p class="text-[8px] text-gray-500 uppercase font-semibold">Osorno • Departamento de Registro Escolar</p>
                    </div>
                </div>
                <div class="text-right">
                    <h2 class="text-xs font-extrabold uppercase tracking-wide">Acta de Calificaciones</h2>
                    <p class="text-[9px] text-blue-900 font-bold uppercase">Curso: ${courseName} • ${semLabel}</p>
                </div>
            </div>

            <table class="w-full border-collapse text-[8px] border border-gray-400">
                <thead>
                    <tr class="bg-gray-100 text-gray-700 uppercase">
                        <th class="border border-gray-400 text-center px-1 py-1 w-6 font-bold">N°</th>
                        <th class="border border-gray-400 text-left px-2 py-1 min-w-[100px] font-bold">Estudiante</th>
                        <th class="border border-gray-400 text-center px-1 py-1 w-18 font-bold">RUT</th>
                        ${subHeadersHtml}
                        <th class="border border-gray-400 text-center px-1 py-1 w-10 font-black bg-blue-100 text-blue-950">Prom.</th>
                        <th class="border border-gray-400 text-center px-1 py-1 w-10 font-bold bg-gray-200">% Asist.</th>
                        <th class="border border-gray-400 text-center px-1 py-1 w-16 font-bold bg-gray-200">Situación</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>

            <div class="grid grid-cols-3 gap-6 text-center text-[8px] font-bold text-gray-600 mt-16">
                <div>
                    <div class="w-24 mx-auto border-t border-gray-400 pt-0.5 mt-8"></div>
                    <p>Firma Profesor Jefe</p>
                </div>
                <div>
                    <div class="w-24 mx-auto border-t border-gray-400 pt-0.5 mt-8"></div>
                    <p>Secretaría de Estudios</p>
                </div>
                <div>
                    <div class="w-24 mx-auto border-t border-gray-400 pt-0.5 mt-8"></div>
                    <p>Firma Dirección</p>
                </div>
            </div>
        </div>
    `;
    triggerPrintAfterImagesLoad();
}

function exportToExcel() {
    const filtered = getFilteredStudents();
    if (filtered.length === 0) {
        showToast('No hay datos en este curso para exportar.', 'error');
        return;
    }

    const currentObj = GRADES.find(g => g.id === state.currentGrade);
    const sem = state.currentSemester || 'S1';
    const semTag = sem === 'S2' ? '2do_Semestre' : '1er_Semestre';

    let csvContent = "\uFEFF";
    const headers = ["N°", "Nombre de Alumno", "RUT"];
    SUBJECTS.forEach(sub => headers.push(`Promedio ${sub.name}`));
    headers.push("Clases Totales", "Clases Asistidas", "Justificados", "% Asistencia", "Justificativos / Obs.", "Situación Final");
    csvContent += headers.join(";") + "\n";

    filtered.forEach((student, index) => {
        const row = [index + 1, `"${student.name}"`, `"${student.rut}"`];
        let totalGeneral = 0;
        let numericSubjectsCount = 0;
        let reprobatedCount = 0;

        SUBJECTS.forEach(subj => {
            const avgVal = getStudentSubjectAverage(student.id, subj.id, sem);
            const isConcept = subj.type === 'concept';
            if (avgVal !== null) {
                if (isConcept) {
                    row.push(avgVal);
                    if (avgVal === 'I') reprobatedCount++;
                } else {
                    row.push(Number(avgVal).toFixed(1));
                    totalGeneral += Number(avgVal);
                    numericSubjectsCount++;
                    if (Number(avgVal) < 4.0) reprobatedCount++;
                }
            } else {
                row.push("-");
            }
        });

        const attStats = getStudentAttendanceStats(student, sem);
        const total = attStats.total;
        const attended = attStats.attended;
        const pct = attStats.pct;
        const obs = (student.attendanceObs?.[sem] || '').replace(/"/g, "'");
        const generalAvg = numericSubjectsCount > 0 ? (totalGeneral / numericSubjectsCount) : 0;

        let situation = "Aprobado";
        if (pct < 85 && total > 0) situation = "Reprobado por Asistencia";
        else if (generalAvg < 4.0 && generalAvg > 0) situation = "Reprobado por Rendimiento";
        else if (reprobatedCount >= 3) situation = "Reprobado";

        row.push(total, attended, attStats.justified, `${pct}%`, `"${obs}"`, situation);
        csvContent += row.join(";") + "\n";
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Planilla_${currentObj.name.replace(/\s+/g, '_')}_${semTag}_GHM_Osorno.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Planilla de ${currentObj.name} exportada con éxito.`, 'success');
}

function downloadBackup() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", "respaldo_multigrado_sistema_notas.json");
    dlAnchorElem.click();
    showToast('Copia de respaldo total descargada correctamente.', 'success');
}

function importBackup(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const importedState = JSON.parse(e.target.result);
            if (importedState.students && importedState.grades) {
                pushHistorySnapshot();
                state = importedState;
                normalizeState();
                syncState();
                buildGradeSelector();
                renderAll();
                showToast('Respaldo cargado correctamente con éxito.', 'success');
            } else {
                showToast('Archivo de respaldo inválido.', 'error');
            }
        } catch (error) {
            showToast('Ocurrió un error al procesar el archivo.', 'error');
        }
    };
    reader.readAsText(file);
}
