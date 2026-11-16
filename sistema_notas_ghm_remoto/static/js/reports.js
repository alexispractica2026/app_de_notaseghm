function populateReportStudentSelector() {
    const sel = document.getElementById('student-report-selector');
    if (!sel) return;
    const filtered = getFilteredStudents();
    const prevVal = sel.value;

    if (filtered.length === 0) {
        sel.innerHTML = `<option value="">-- Sin estudiantes en este curso --</option>`;
        return;
    }

    sel.innerHTML = filtered.map((s, i) => `<option value="${s.id}">${i + 1}. ${escapeHtml(s.name)}</option>`).join('');
    if (filtered.some(s => s.id === prevVal)) {
        sel.value = prevVal;
    }
}

function getStudentAnnualSubjectAverage(studentId, subjectId) {
    const subj = SUBJECTS.find(s => s.id === subjectId);
    const avg1 = getStudentSubjectAverage(studentId, subjectId, 'S1');
    const avg2 = getStudentSubjectAverage(studentId, subjectId, 'S2');

    if (subj && subj.type === 'concept') {
        if (avg1 && avg2) {
            const v = ((CONCEPT_VALUES[avg1] || 4.0) + (CONCEPT_VALUES[avg2] || 4.0)) / 2;
            return getConceptFromValue(v);
        }
        return avg2 || avg1 || null;
    }

    if (avg1 !== null && avg2 !== null) {
        return Math.round(((Number(avg1) + Number(avg2)) / 2) * 10) / 10;
    }
    return avg1 !== null ? avg1 : avg2;
}

function computeGeneralAverageForPeriod(studentId, period) {
    const numericSubjects = SUBJECTS.filter(s => s.type === 'numeric');
    const vals = [];

    numericSubjects.forEach(subj => {
        let v = null;
        if (period === 'ANUAL') v = getStudentAnnualSubjectAverage(studentId, subj.id);
        else v = getStudentSubjectAverage(studentId, subj.id, period);

        if (v !== null && !isNaN(Number(v))) {
            vals.push(Number(v));
        }
    });

    if (vals.length === 0) return null;
    const sum = vals.reduce((a, b) => a + b, 0);
    return Math.round((sum / vals.length) * 10) / 10;
}

function buildStudentCertificateHtml(student) {
    const year = state.schoolYear || 2026;
    const gradeCode = student.grade || state.currentGrade || '1B';
    const gradeLabel = GRADE_LABELS[gradeCode] || '1° Año Básico';
    const period = state.currentSemester || 'S1';
    const headTeacher = (state.headTeachers && state.headTeachers[gradeCode]) || 'Profesor(a) Jefe';

    const periodTitle = period === 'ANUAL'
        ? `INFORME ANUAL DE CALIFICACIONES ${year}`
        : `INFORME DE NOTAS - ${period === 'S1' ? '1° SEMESTRE' : '2° SEMESTRE'} ${year}`;

    const rowsHtml = SUBJECTS.map(subj => {
        const isConcept = subj.type === 'concept';
        const s1 = getStudentSubjectAverage(student.id, subj.id, 'S1');
        const s2 = getStudentSubjectAverage(student.id, subj.id, 'S2');
        const anual = getStudentAnnualSubjectAverage(student.id, subj.id);

        const fmt = (val) => {
            if (val === null || val === undefined) return '-';
            return isConcept ? val : Number(val).toFixed(1);
        };

        const color = (val) => {
            if (val === null || val === undefined) return 'text-gray-400';
            const bad = isConcept ? (val === 'I') : (Number(val) < 4.0);
            return bad ? 'text-red-600 font-bold' : 'text-gray-900 font-semibold';
        };

        if (period === 'ANUAL') {
            return `
                <tr class="border-b border-gray-300">
                    <td class="py-1.5 px-2 text-left font-medium">${subj.name}</td>
                    <td class="py-1.5 px-2 text-center ${color(s1)}">${fmt(s1)}</td>
                    <td class="py-1.5 px-2 text-center ${color(s2)}">${fmt(s2)}</td>
                    <td class="py-1.5 px-2 text-center bg-gray-100 font-bold ${color(anual)}">${fmt(anual)}</td>
                </tr>
            `;
        }

        const activeVal = period === 'S1' ? s1 : s2;
        const subGrades = state.grades[student.id]?.[period]?.[subj.id] || [];
        const partials = subGrades
            .filter(g => g !== null && g !== '')
            .map(g => isConcept ? g : Number(g).toFixed(1))
            .join(' - ');

        return `
            <tr class="border-b border-gray-300">
                <td class="py-1.5 px-2 text-left font-medium">${subj.name}</td>
                <td class="py-1.5 px-2 text-left text-[11px] text-gray-600">${partials || 'Sin calificaciones'}</td>
                <td class="py-1.5 px-2 text-center bg-gray-100 font-bold ${color(activeVal)}">${fmt(activeVal)}</td>
            </tr>
        `;
    }).join('');

    const genS1 = computeGeneralAverageForPeriod(student.id, 'S1');
    const genS2 = computeGeneralAverageForPeriod(student.id, 'S2');
    const genAnual = computeGeneralAverageForPeriod(student.id, 'ANUAL');

    const attStats = period === 'ANUAL'
        ? getStudentAnnualAttendanceStats(student)
        : getStudentSemesterAttendanceStats(student, period);

    const obsText = period === 'ANUAL'
        ? [student.attendanceObs?.S1, student.attendanceObs?.S2].filter(Boolean).join(' | ')
        : (student.attendanceObs?.[period] || '');

    const tableHeader = period === 'ANUAL'
        ? `<tr class="bg-blue-950 text-white text-[11px] uppercase">
            <th class="py-2 px-2 text-left">Asignatura</th>
            <th class="py-2 px-2 text-center w-20">1° Sem</th>
            <th class="py-2 px-2 text-center w-20">2° Sem</th>
            <th class="py-2 px-2 text-center w-24">Prom. Final</th>
           </tr>`
        : `<tr class="bg-blue-950 text-white text-[11px] uppercase">
            <th class="py-2 px-2 text-left">Asignatura</th>
            <th class="py-2 px-2 text-left">Calificaciones Parciales</th>
            <th class="py-2 px-2 text-center w-24">Promedio</th>
           </tr>`;

    const summaryRow = period === 'ANUAL'
        ? `<tr class="bg-blue-50 font-bold border-t-2 border-blue-950">
            <td class="py-2 px-2 text-left">PROMEDIO GENERAL</td>
            <td class="py-2 px-2 text-center">${genS1 !== null ? genS1.toFixed(1) : '-'}</td>
            <td class="py-2 px-2 text-center">${genS2 !== null ? genS2.toFixed(1) : '-'}</td>
            <td class="py-2 px-2 text-center text-blue-950 text-sm">${genAnual !== null ? genAnual.toFixed(1) : '-'}</td>
           </tr>`
        : `<tr class="bg-blue-50 font-bold border-t-2 border-blue-950">
            <td class="py-2 px-2 text-left" colspan="2">PROMEDIO GENERAL DEL PERÍODO</td>
            <td class="py-2 px-2 text-center text-blue-950 text-sm">${(period === 'S1' ? genS1 : genS2) !== null ? (period === 'S1' ? genS1 : genS2).toFixed(1) : '-'}</td>
           </tr>`;

    return `
        <div class="certificate-page p-2 text-xs text-gray-900">
            <div class="flex items-center justify-between border-b-2 border-blue-950 pb-3 mb-4">
                <div>
                    <h1 class="text-base font-black text-blue-950 uppercase">Escuela García Hurtado de Mendoza</h1>
                    <p class="text-[11px] text-gray-600 font-semibold">RBD 7337-7 • OSORNO, REGIÓN DE LOS LAGOS • CHILE</p>
                </div>
                <div class="text-right">
                    <span class="inline-block bg-blue-950 text-white text-[10px] font-bold px-2.5 py-1 rounded">AÑO ESCOLAR ${year}</span>
                </div>
            </div>

            <h2 class="text-center font-black text-sm uppercase tracking-wide mb-4 underline">${periodTitle}</h2>

            <div class="grid grid-cols-2 gap-2 bg-gray-50 border border-gray-300 rounded p-3 mb-4 text-xs">
                <div><span class="font-bold">Estudiante:</span> ${escapeHtml(student.name)}</div>
                <div><span class="font-bold">RUT:</span> ${escapeHtml(student.rut || 'Sin registro')}</div>
                <div><span class="font-bold">Curso:</span> ${gradeLabel}</div>
                <div><span class="font-bold">Profesor(a) Jefe:</span> ${escapeHtml(headTeacher)}</div>
            </div>

            <table class="w-full border border-gray-300 border-collapse mb-4">
                <thead>${tableHeader}</thead>
                <tbody>
                    ${rowsHtml}
                    ${summaryRow}
                </tbody>
            </table>

            <div class="border border-gray-300 rounded p-3 mb-8 bg-gray-50">
                <div class="flex justify-between font-bold mb-1">
                    <span>Porcentaje de Asistencia: ${attStats.pct}%</span>
                    <span>Días Asistidos: ${attStats.attended} / ${attStats.total || 'Sin registro'}</span>
                </div>
                <p class="text-[11px] text-gray-700"><span class="font-bold">Observaciones:</span> ${escapeHtml(obsText || 'Sin observaciones registradas.')}</p>
            </div>

            <div class="grid grid-cols-2 gap-12 pt-8 text-center text-[11px]">
                <div>
                    <div class="border-t border-gray-800 pt-1 font-bold">${escapeHtml(headTeacher)}</div>
                    <div class="text-gray-600">Profesor(a) Jefe</div>
                </div>
                <div>
                    <div class="border-t border-gray-800 pt-1 font-bold">Dirección / UTP</div>
                    <div class="text-gray-600">Escuela García Hurtado de Mendoza</div>
                </div>
            </div>
        </div>
    `;
}

function generateReport() {
    const view = document.getElementById('report-view');
    const sel = document.getElementById('student-report-selector');
    if (!view || !sel) return;

    const student = state.students.find(s => s.id === sel.value);
    if (!student) {
        view.innerHTML = `<p class="text-center text-gray-400 py-10">Selecciona un estudiante para visualizar su informe.</p>`;
        return;
    }

    view.innerHTML = buildStudentCertificateHtml(student);
}

function printReport() {
    const view = document.getElementById('report-view');
    const printArea = document.getElementById('print-area');
    if (!view || !printArea) return;
    printArea.innerHTML = view.innerHTML;
    window.print();
}

function printAllStudentReports() {
    const filtered = getFilteredStudents();
    const printArea = document.getElementById('print-area');
    if (!printArea || filtered.length === 0) {
        showToast('No hay estudiantes en este curso para imprimir.', 'error');
        return;
    }

    printArea.innerHTML = filtered.map((st, idx) => `
        <div style="${idx < filtered.length - 1 ? 'page-break-after: always;' : ''}">
            ${buildStudentCertificateHtml(st)}
        </div>
    `).join('');

    window.print();
}

function printCourseActa() {
    const filtered = getFilteredStudents();
    const printArea = document.getElementById('print-area');
    if (!printArea || filtered.length === 0) {
        showToast('No hay estudiantes en este curso para generar el acta.', 'error');
        return;
    }

    const year = state.schoolYear || 2026;
    const gradeCode = state.currentGrade || '1B';
    const gradeLabel = GRADE_LABELS[gradeCode] || '1° Año Básico';
    const period = state.currentSemester || 'S1';
    const periodLabel = period === 'ANUAL' ? 'ANUAL' : (period === 'S1' ? '1° SEMESTRE' : '2° SEMESTRE');

    const headers = SUBJECTS.map(s => `<th class="border border-gray-400 px-1 py-1 text-[9px] text-center">${s.name.slice(0, 6)}.</th>`).join('');

    const rows = filtered.map((st, i) => {
        const cells = SUBJECTS.map(subj => {
            const val = period === 'ANUAL'
                ? getStudentAnnualSubjectAverage(st.id, subj.id)
                : getStudentSubjectAverage(st.id, subj.id, period);
            const disp = val === null ? '-' : (subj.type === 'concept' ? val : Number(val).toFixed(1));
            return `<td class="border border-gray-400 px-1 py-1 text-center text-[10px]">${disp}</td>`;
        }).join('');

        const gen = computeGeneralAverageForPeriod(st.id, period);
        const att = period === 'ANUAL' ? getStudentAnnualAttendanceStats(st) : getStudentSemesterAttendanceStats(st, period);

        return `
            <tr>
                <td class="border border-gray-400 px-1 py-1 text-center text-[10px]">${i + 1}</td>
                <td class="border border-gray-400 px-2 py-1 text-left text-[10px] font-semibold">${escapeHtml(st.name)}</td>
                ${cells}
                <td class="border border-gray-400 px-1 py-1 text-center text-[10px] font-bold bg-gray-100">${gen !== null ? gen.toFixed(1) : '-'}</td>
                <td class="border border-gray-400 px-1 py-1 text-center text-[10px]">${att.pct}%</td>
            </tr>
        `;
    }).join('');

    printArea.innerHTML = `
        <div class="p-2">
            <h1 class="text-sm font-black uppercase text-center">Escuela García Hurtado de Mendoza • RBD 7337-7 • Osorno</h1>
            <h2 class="text-xs font-bold text-center mb-3">ACTA DE CALIFICACIONES Y ASISTENCIA • ${gradeLabel.toUpperCase()} • ${periodLabel} ${year}</h2>
            <table class="w-full border-collapse border border-gray-400">
                <thead>
                    <tr class="bg-gray-200">
                        <th class="border border-gray-400 px-1 py-1 text-[9px]">N°</th>
                        <th class="border border-gray-400 px-2 py-1 text-left text-[9px]">Estudiante</th>
                        ${headers}
                        <th class="border border-gray-400 px-1 py-1 text-[9px]">PROM</th>
                        <th class="border border-gray-400 px-1 py-1 text-[9px]">ASIST</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        </div>
    `;

    window.print();
}

function exportToExcel() {
    const filtered = getFilteredStudents();
    if (filtered.length === 0) {
        showToast('No hay estudiantes en este curso para exportar.', 'error');
        return;
    }

    const year = state.schoolYear || 2026;
    const gradeCode = state.currentGrade || '1B';
    const period = state.currentSemester || 'S1';

    const headerRow = ['N°', 'Nombre', 'RUT', ...SUBJECTS.map(s => s.name), 'Promedio General', '% Asistencia'];
    const csvRows = [headerRow.join(';')];

    filtered.forEach((st, idx) => {
        const subjectVals = SUBJECTS.map(subj => {
            const val = period === 'ANUAL'
                ? getStudentAnnualSubjectAverage(st.id, subj.id)
                : getStudentSubjectAverage(st.id, subj.id, period);
            if (val === null) return '';
            return subj.type === 'concept' ? val : Number(val).toFixed(1).replace('.', ',');
        });

        const gen = computeGeneralAverageForPeriod(st.id, period);
        const att = period === 'ANUAL' ? getStudentAnnualAttendanceStats(st) : getStudentSemesterAttendanceStats(st, period);

        const row = [
            idx + 1,
            `"${st.name}"`,
            st.rut || '',
            ...subjectVals,
            gen !== null ? gen.toFixed(1).replace('.', ',') : '',
            `${att.pct}%`
        ];
        csvRows.push(row.join(';'));
    });

    const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Notas_${gradeCode}_${period}_${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Planilla CSV descargada.', 'success');
}

function downloadBackup() {
    const year = state.schoolYear || 2026;
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Respaldo_Escuela_GHM_${year}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo JSON exportado.', 'success');
}

function importBackup(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const imported = JSON.parse(e.target.result);
            if (!imported || !Array.isArray(imported.students)) {
                showToast('Archivo de respaldo inválido.', 'error');
                return;
            }
            pushHistorySnapshot();
            state = imported;
            normalizeState();
            syncState();
            renderAll();
            showToast('Respaldo restaurado exitosamente.', 'success');
        } catch (err) {
            showToast('Error al leer el archivo JSON.', 'error');
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}
