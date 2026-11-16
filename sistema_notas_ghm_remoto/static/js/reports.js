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
        ? 'CERTIFICADO ANUAL DE CALIFICACIONES'
        : `CERTIFICADO DE CALIFICACIONES - ${period === 'S1' ? '1° SEMESTRE' : '2° SEMESTRE'}`;

    const periodLabel = period === 'ANUAL'
        ? 'Calificación Anual'
        : (period === 'S1' ? '1° Semestre' : '2° Semestre');

    const rowsHtml = SUBJECTS.map(subj => {
        const isConcept = subj.type === 'concept';
        const s1 = getStudentSubjectAverage(student.id, subj.id, 'S1');
        const s2 = getStudentSubjectAverage(student.id, subj.id, 'S2');
        const anual = getStudentAnnualSubjectAverage(student.id, subj.id);

        const activeVal = period === 'ANUAL' ? anual : (period === 'S1' ? s1 : s2);

        const gS1 = (state.grades[student.id]?.S1?.[subj.id] || [])
            .filter(g => g !== null && g !== '')
            .map(g => isConcept ? g : Number(g).toFixed(1));
        const gS2 = (state.grades[student.id]?.S2?.[subj.id] || [])
            .filter(g => g !== null && g !== '')
            .map(g => isConcept ? g : Number(g).toFixed(1));

        const partialsList = period === 'ANUAL' ? [...gS1, ...gS2] : (period === 'S1' ? gS1 : gS2);
        const partialsHtml = partialsList.length > 0
            ? `<span class="text-blue-700 font-medium tracking-wide">${partialsList.join(' ')}</span>`
            : `<span class="italic text-gray-500">Sin Notas</span>`;

        const fmtVal = activeVal === null || activeVal === undefined
            ? '-'
            : (isConcept ? activeVal : Number(activeVal).toFixed(1));

        const valColor = activeVal === null || activeVal === undefined
            ? 'text-gray-500'
            : ((isConcept ? activeVal === 'I' : Number(activeVal) < 4.0) ? 'text-red-600 font-bold' : 'text-blue-700 font-bold');

        return `
            <tr class="border-b border-gray-800">
                <td class="py-1.5 px-3 text-left border-r border-gray-800 font-medium text-gray-900">${subj.name}</td>
                <td class="py-1.5 px-3 text-center border-r border-gray-800 text-[11px]">${partialsHtml}</td>
                <td class="py-1.5 px-3 text-center ${valColor}">${fmtVal}</td>
            </tr>
        `;
    }).join('');

    const genAvg = computeGeneralAverageForPeriod(student.id, period);
    const attStats = period === 'ANUAL'
        ? getStudentAnnualAttendanceStats(student)
        : getStudentSemesterAttendanceStats(student, period);

    const obsText = period === 'ANUAL'
        ? [student.attendanceObs?.S1, student.attendanceObs?.S2].filter(Boolean).join(' | ')
        : (student.attendanceObs?.[period] || '');

    const approved = genAvg !== null && genAvg >= 4.0 && attStats.pct >= 85;
    const statusText = genAvg === null
        ? 'EN PROCESO'
        : (approved ? 'APROBADO(A)' : 'REPROBADO(A)');
    const statusColor = genAvg === null
        ? 'text-gray-700'
        : (approved ? 'text-emerald-700' : 'text-red-600');

    return `
        <div class="certificate-page p-2 text-xs text-gray-900 bg-white">
            <!-- ENCABEZADO OFICIAL CON LOGO -->
            <div class="flex items-center justify-between border-b-2 border-blue-900 pb-3 mb-4">
                <div class="flex items-center gap-3">
                    <img src="/static/img/garcia.jpg" alt="Insignia Escuela García Hurtado de Mendoza" class="w-16 h-20 object-contain" onerror="this.style.display='none'">
                    <div>
                        <h1 class="text-base font-black text-blue-900 uppercase tracking-tight">ESCUELA GARCÍA HURTADO DE MENDOZA</h1>
                        <p class="text-[11px] text-gray-600 font-medium">Osorno, Región de Los Lagos, Chile | RBD: 7337-7</p>
                    </div>
                </div>
                <div class="text-right text-[10px] leading-tight">
                    <div class="font-extrabold text-gray-800 uppercase">MINISTERIO DE EDUCACIÓN</div>
                    <div class="font-bold text-gray-700">República de Chile</div>
                    <div class="text-blue-900 font-bold mt-1">Año Escolar ${year}</div>
                </div>
            </div>

            <!-- TÍTULO -->
            <h2 class="text-center font-black text-base uppercase tracking-wide mb-3 text-gray-900">${periodTitle}</h2>

            <!-- DECRETO MINISTERIAL -->
            <div class="border border-gray-300 bg-gray-50/70 p-2.5 mb-4 text-[10px] leading-relaxed text-gray-700 text-justify">
                RECONOCIDO OFICIALMENTE POR EL MINISTERIO DE EDUCACIÓN DE LA REPÚBLICA DE CHILE SEGÚN Res.Rec. Oficial/doc Traspaso N° 9965 del año 1981 ROL BASE DE DATOS N° 7337 - 7 OTORGA EL PRESENTE CERTIFICADO DE CALIFICACIONES ANUALES Y SITUACION FINAL A DON(A) <strong class="text-gray-950 uppercase">${escapeHtml(student.name)}</strong> RUN: <strong class="text-gray-950">${escapeHtml(student.rut || 'Sin registro')}</strong> DEL CURSO <strong class="text-gray-950 uppercase">${gradeLabel}</strong> DE ENSEÑANZA BÁSICA DE ACUERDO AL PLAN Y PROGRAMAS DE ESTUDIOS APROBADOS POR DECRETO O RESOL. EXENTA N° 2960 DEL AÑO 2012 Y REGLAMENTO DE EVALUACION Y PROMOCION DTO.EXENTO N°67 DE 2018.
            </div>

            <!-- DATOS DEL ESTUDIANTE -->
            <div class="grid grid-cols-2 gap-x-6 gap-y-1.5 mb-4 text-xs">
                <div class="border-b border-dotted border-gray-400 pb-1">
                    <span class="font-bold text-gray-900">Estudiante:</span> <span class="uppercase">${escapeHtml(student.name)}</span>
                </div>
                <div class="border-b border-dotted border-gray-400 pb-1">
                    <span class="font-bold text-gray-900">RUN:</span> ${escapeHtml(student.rut || 'Sin registro')}
                </div>
                <div class="border-b border-dotted border-gray-400 pb-1">
                    <span class="font-bold text-gray-900">Curso:</span> ${gradeLabel}
                </div>
                <div class="border-b border-dotted border-gray-400 pb-1">
                    <span class="font-bold text-gray-900">Período Académico:</span> ${periodLabel}
                </div>
                <div class="border-b border-dotted border-gray-400 pb-1">
                    <span class="font-bold text-gray-900">Profesor(a) Jefe:</span> ${escapeHtml(headTeacher)}
                </div>
                <div class="border-b border-dotted border-gray-400 pb-1">
                    <span class="font-bold text-gray-900">Establecimiento:</span> Escuela García Hurtado de Mendoza
                </div>
            </div>

            <!-- TABLA DE CALIFICACIONES -->
            <h3 class="font-bold text-xs text-gray-900 mb-1.5">Calificaciones de Plan de Estudios</h3>
            <table class="w-full border border-gray-800 border-collapse mb-3 text-xs">
                <thead>
                    <tr class="bg-gray-100 border-b border-gray-800 text-gray-900 font-bold">
                        <th class="py-2 px-3 text-left border-r border-gray-800 w-56">Asignatura</th>
                        <th class="py-2 px-3 text-center border-r border-gray-800">Calificaciones Parciales</th>
                        <th class="py-2 px-3 text-center w-24">Promedio<br>Período</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>

            <!-- RESUMEN PROMEDIO Y ASISTENCIA -->
            <div class="grid grid-cols-2 gap-3 mb-2">
                <div class="border border-gray-800 px-3 py-2 font-black text-xs uppercase">
                    PROMEDIO GENERAL PLANILLA (*): <span class="text-blue-700 text-sm">${genAvg !== null ? genAvg.toFixed(1) : '-'}</span>
                </div>
                <div class="border border-gray-800 px-3 py-2 font-black text-xs uppercase">
                    ASISTENCIA ACUMULADA: <span class="${attStats.pct >= 85 ? 'text-emerald-700' : 'text-red-600'} text-sm">${attStats.pct}%</span>
                </div>
            </div>

            <p class="text-[10px] italic text-gray-600 mb-3">
                (*) Según Reglamento Decreto Exento N° 67 de 2018, las calificaciones cualitativas (conceptos en Orientación y Religión) no influyen en el promedio general del estudiante.
            </p>

            <!-- SITUACIÓN FINAL -->
            <div class="border border-gray-800 px-3 py-2 font-black text-xs uppercase mb-3">
                SITUACIÓN FINAL ACADÉMICA: <span class="${statusColor}">${statusText}</span>
            </div>

            ${obsText ? `<div class="text-[11px] text-gray-700 mb-6"><span class="font-bold">Observaciones:</span> ${escapeHtml(obsText)}</div>` : '<div class="mb-8"></div>'}

            <!-- FIRMAS -->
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

    const headers = SUBJECTS.map(s => `<th class="border border-gray-800 px-1 py-1 text-[9px] text-center">${s.name.slice(0, 6)}.</th>`).join('');

    const rows = filtered.map((st, i) => {
        const cells = SUBJECTS.map(subj => {
            const val = period === 'ANUAL'
                ? getStudentAnnualSubjectAverage(st.id, subj.id)
                : getStudentSubjectAverage(st.id, subj.id, period);
            const disp = val === null ? '-' : (subj.type === 'concept' ? val : Number(val).toFixed(1));
            return `<td class="border border-gray-800 px-1 py-1 text-center text-[10px]">${disp}</td>`;
        }).join('');

        const gen = computeGeneralAverageForPeriod(st.id, period);
        const att = period === 'ANUAL' ? getStudentAnnualAttendanceStats(st) : getStudentSemesterAttendanceStats(st, period);

        return `
            <tr>
                <td class="border border-gray-800 px-1 py-1 text-center text-[10px]">${i + 1}</td>
                <td class="border border-gray-800 px-2 py-1 text-left text-[10px] font-semibold uppercase">${escapeHtml(st.name)}</td>
                ${cells}
                <td class="border border-gray-800 px-1 py-1 text-center text-[10px] font-bold bg-gray-100">${gen !== null ? gen.toFixed(1) : '-'}</td>
                <td class="border border-gray-800 px-1 py-1 text-center text-[10px]">${att.pct}%</td>
            </tr>
        `;
    }).join('');

    printArea.innerHTML = `
        <div class="p-2">
            <div class="flex items-center justify-between border-b-2 border-blue-900 pb-2 mb-3">
                <div class="flex items-center gap-3">
                    <img src="/static/img/garcia.jpg" alt="Logo" class="w-12 h-14 object-contain" onerror="this.style.display='none'">
                    <div>
                        <h1 class="text-sm font-black text-blue-900 uppercase">Escuela García Hurtado de Mendoza</h1>
                        <p class="text-[10px] text-gray-600">Osorno, Región de Los Lagos, Chile | RBD: 7337-7</p>
                    </div>
                </div>
                <div class="text-right text-[10px] font-bold">
                    <div>MINISTERIO DE EDUCACIÓN</div>
                    <div>ACTA OFICIAL ${year}</div>
                </div>
            </div>
            <h2 class="text-xs font-bold text-center mb-3 uppercase">ACTA DE CALIFICACIONES Y ASISTENCIA • ${gradeLabel} • ${periodLabel} ${year}</h2>
            <table class="w-full border-collapse border border-gray-800">
                <thead>
                    <tr class="bg-gray-100">
                        <th class="border border-gray-800 px-1 py-1 text-[9px]">N°</th>
                        <th class="border border-gray-800 px-2 py-1 text-left text-[9px]">Estudiante</th>
                        ${headers}
                        <th class="border border-gray-800 px-1 py-1 text-[9px]">PROM</th>
                        <th class="border border-gray-800 px-1 py-1 text-[9px]">ASIST</th>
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
