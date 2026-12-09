function populateReportStudentSelector() {
    const sel = document.getElementById('student-report-selector');
    if (!sel) return;
    const filtered = getFilteredStudents();
    const prevVal = sel.value;

    if (filtered.length === 0) {
        sel.innerHTML = `<option value="">-- Sin estudiantes en este curso --</option>`;
        updateStatusToggleUI(null);
        syncReportObservationInput(null);
        return;
    }

    sel.innerHTML = filtered.map((s, i) => `<option value="${s.id}">${i + 1}. ${escapeHtml(s.name)}</option>`).join('');
    if (filtered.some(s => s.id === prevVal)) {
        sel.value = prevVal;
    }

    const activeStudent = state.students.find(s => s.id === sel.value);
    updateStatusToggleUI(activeStudent);
    syncReportObservationInput(activeStudent);
}

function getStudentReportObservation(student, period) {
    if (!student || !student.reportObs) return '';
    return student.reportObs[period] || '';
}

function syncReportObservationInput(student) {
    const obsInput = document.getElementById('student-report-obs-input');
    if (!obsInput) return;

    if (!student) {
        obsInput.value = '';
        obsInput.disabled = true;
        return;
    }

    obsInput.disabled = false;
    const period = state.currentSemester || 'S1';
    const currentText = getStudentReportObservation(student, period);
    if (obsInput.value !== currentText) {
        obsInput.value = currentText;
    }
}

let __reportObsSaveTimer = null;

function updateStudentReportObservation(value) {
    const sel = document.getElementById('student-report-selector');
    if (!sel || !sel.value) return;

    const student = state.students.find(s => s.id === sel.value);
    if (!student) return;

    const period = state.currentSemester || 'S1';
    if (!student.reportObs) {
        student.reportObs = {};
    }

    if (value.trim() === '') {
        delete student.reportObs[period];
    } else {
        student.reportObs[period] = value;
    }

    const view = document.getElementById('report-view');
    if (view) {
        view.innerHTML = buildStudentCertificateHtml(student);
    }

    clearTimeout(__reportObsSaveTimer);
    __reportObsSaveTimer = setTimeout(() => {
        syncState();
    }, 500);
}

function getStudentManualStatus(student, period) {
    if (!student || !student.manualPromotionStatus) return 'AUTO';
    return student.manualPromotionStatus[period] || 'AUTO';
}

function updateStatusToggleUI(student) {
    const period = state.currentSemester || 'S1';
    const currentStatus = getStudentManualStatus(student, period);

    const btnAuto = document.getElementById('status-toggle-auto');
    const btnApproved = document.getElementById('status-toggle-approved');
    const btnFailed = document.getElementById('status-toggle-failed');
    if (!btnAuto || !btnApproved || !btnFailed) return;

    const inactiveClass = 'px-2.5 py-1.5 text-xs font-bold rounded-md transition text-gray-700 hover:bg-white';
    btnAuto.className = currentStatus === 'AUTO'
        ? 'px-2.5 py-1.5 text-xs font-bold rounded-md transition bg-blue-900 text-white shadow-2xs'
        : inactiveClass;
    btnApproved.className = currentStatus === 'APPROVED'
        ? 'px-2.5 py-1.5 text-xs font-bold rounded-md transition bg-emerald-600 text-white shadow-2xs'
        : inactiveClass;
    btnFailed.className = currentStatus === 'FAILED'
        ? 'px-2.5 py-1.5 text-xs font-bold rounded-md transition bg-red-600 text-white shadow-2xs'
        : inactiveClass;
}

function setStudentManualStatus(newStatus) {
    const sel = document.getElementById('student-report-selector');
    if (!sel || !sel.value) {
        showToast('Selecciona un estudiante primero.', 'error');
        return;
    }

    const student = state.students.find(s => s.id === sel.value);
    if (!student) return;

    const period = state.currentSemester || 'S1';
    pushHistorySnapshot();

    if (!student.manualPromotionStatus) {
        student.manualPromotionStatus = {};
    }

    if (newStatus === 'AUTO') {
        delete student.manualPromotionStatus[period];
    } else {
        student.manualPromotionStatus[period] = newStatus;
    }

    updateStatusToggleUI(student);
    syncState();
    generateReport();

    const labelMap = {
        AUTO: 'Automático (Decreto 67)',
        APPROVED: 'Aprobado (Manual)',
        FAILED: 'Reprobado (Manual)'
    };
    showToast(`Situación fijada en: ${labelMap[newStatus] || newStatus}`, 'success');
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

function evaluateDecreto67Status(student, period = 'ANUAL') {
    const numericSubjects = SUBJECTS.filter(s => s.type === 'numeric');
    const vals = [];
    const failedSubjects = [];

    numericSubjects.forEach(subj => {
        const v = period === 'ANUAL'
            ? getStudentAnnualSubjectAverage(student.id, subj.id)
            : getStudentSubjectAverage(student.id, subj.id, period);

        if (v !== null && !isNaN(Number(v))) {
            const num = Number(v);
            vals.push(num);
            if (num < 4.0) {
                failedSubjects.push(subj.name);
            }
        }
    });

    const attStats = period === 'ANUAL'
        ? getStudentAnnualAttendanceStats(student)
        : getStudentSemesterAttendanceStats(student, period);

    const manualOverride = getStudentManualStatus(student, period);

    if (vals.length === 0) {
        return {
            hasGrades: manualOverride !== 'AUTO',
            approved: manualOverride === 'FAILED' ? false : true,
            manualOverride,
            genAvg: null,
            failedCount: 0,
            failedSubjects: [],
            attPct: attStats.pct,
            totalAttDays: attStats.totalDays || 0,
            reason: manualOverride === 'APPROVED'
                ? 'Aprobado por resolución docente / Consejo de Profesores'
                : (manualOverride === 'FAILED' ? 'Reprobado por resolución docente / Consejo de Profesores' : '')
        };
    }

    const sum = vals.reduce((a, b) => a + b, 0);
    const genAvg = Math.round((sum / vals.length) * 10) / 10;
    const failedCount = failedSubjects.length;
    const hasAttendanceRecord = (attStats.totalDays || 0) > 0;
    const attendanceOk = !hasAttendanceRecord || attStats.pct >= 85;

    let gradesOk = false;
    let gradeReason = '';

    if (failedCount === 0) {
        gradesOk = genAvg >= 4.0;
    } else if (failedCount === 1) {
        gradesOk = genAvg >= 4.5;
        if (!gradesOk) {
            gradeReason = `1 asignatura reprobada (exige prom. ≥ 4,5; obtuvo ${genAvg.toFixed(1)})`;
        }
    } else if (failedCount === 2) {
        gradesOk = genAvg >= 5.0;
        if (!gradesOk) {
            gradeReason = `2 asignaturas reprobadas (exige prom. ≥ 5,0; obtuvo ${genAvg.toFixed(1)})`;
        }
    } else {
        gradesOk = false;
        gradeReason = `${failedCount} asignaturas reprobadas (máx. permitido: 2)`;
    }

    const reasons = [];
    if (!gradesOk && gradeReason) reasons.push(gradeReason);
    if (!attendanceOk) reasons.push(`Asistencia ${attStats.pct}% (mínimo legal 85%)`);

    let finalApproved = gradesOk && attendanceOk;
    let finalReason = reasons.join(' • ');

    if (manualOverride === 'APPROVED') {
        finalApproved = true;
        finalReason = 'Aprobado por resolución docente / Consejo de Profesores';
    } else if (manualOverride === 'FAILED') {
        finalApproved = false;
        finalReason = finalReason
            ? `${finalReason} • Reprobado por resolución docente`
            : 'Reprobado por resolución docente / Consejo de Profesores';
    }

    return {
        hasGrades: true,
        approved: finalApproved,
        manualOverride,
        genAvg,
        failedCount,
        failedSubjects,
        attPct: attStats.pct,
        totalAttDays: attStats.totalDays || 0,
        reason: finalReason
    };
}

function formatGradeCell(val, isConcept) {
    if (val === null || val === undefined || val === '') {
        return { text: '-', colorClass: 'text-gray-400' };
    }
    const text = isConcept ? val : Number(val).toFixed(1);
    const isBad = isConcept ? val === 'I' : Number(val) < 4.0;
    return {
        text,
        colorClass: isBad ? 'text-red-600 font-black' : 'text-blue-800 font-black'
    };
}

function buildStudentCertificateHtml(student) {
    const year = state.schoolYear || 2026;
    const gradeCode = student.grade || state.currentGrade || '1B';
    const gradeLabel = GRADE_LABELS[gradeCode] || '1° Año Básico';
    const period = state.currentSemester || 'S1';
    const isAnnual = period === 'ANUAL';
    const headTeacher = (state.headTeachers && state.headTeachers[gradeCode]) || 'Profesor(a) Jefe';

    const periodTitle = isAnnual
        ? 'CERTIFICADO ANUAL DE CALIFICACIONES'
        : `CERTIFICADO DE CALIFICACIONES - ${period === 'S1' ? '1° SEMESTRE' : '2° SEMESTRE'}`;

    const periodLabel = isAnnual
        ? 'Calificación Anual'
        : (period === 'S1' ? '1° Semestre' : '2° Semestre');

    const tableHeadHtml = isAnnual
        ? `
            <tr class="bg-blue-900 text-white font-bold uppercase text-[11px]">
                <th class="py-2 px-3 text-left border-r border-blue-700">Asignatura</th>
                <th class="py-2 px-3 text-center border-r border-blue-700 w-28">Prom.<br>1° Sem.</th>
                <th class="py-2 px-3 text-center border-r border-blue-700 w-28">Prom.<br>2° Sem.</th>
                <th class="py-2 px-3 text-center bg-blue-950 text-yellow-300 w-28">Promedio<br>Final</th>
            </tr>
        `
        : `
            <tr class="bg-blue-900 text-white font-bold uppercase text-[11px]">
                <th class="py-2 px-3 text-left border-r border-blue-700 w-56">Asignatura</th>
                <th class="py-2 px-3 text-center border-r border-blue-700">Calificaciones Parciales</th>
                <th class="py-2 px-3 text-center bg-blue-950 text-yellow-300 w-24">Promedio<br>Período</th>
            </tr>
        `;

    const rowsHtml = SUBJECTS.map((subj, idx) => {
        const isConcept = subj.type === 'concept';
        const s1 = getStudentSubjectAverage(student.id, subj.id, 'S1');
        const s2 = getStudentSubjectAverage(student.id, subj.id, 'S2');
        const anual = getStudentAnnualSubjectAverage(student.id, subj.id);
        const rowBg = idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';

        if (isAnnual) {
            const cS1 = formatGradeCell(s1, isConcept);
            const cS2 = formatGradeCell(s2, isConcept);
            const cFinal = formatGradeCell(anual, isConcept);

            return `
                <tr class="border-b border-blue-900/20 ${rowBg}">
                    <td class="py-1.5 px-3 text-left border-r border-blue-900/20 font-semibold text-gray-900">${subj.name}</td>
                    <td class="py-1.5 px-3 text-center border-r border-blue-900/20 text-xs ${cS1.colorClass}">${cS1.text}</td>
                    <td class="py-1.5 px-3 text-center border-r border-blue-900/20 text-xs ${cS2.colorClass}">${cS2.text}</td>
                    <td class="py-1.5 px-3 text-center bg-blue-50/40 text-xs ${cFinal.colorClass}">${cFinal.text}</td>
                </tr>
            `;
        }

        const activeVal = period === 'S1' ? s1 : s2;
        const partialsList = (state.grades[student.id]?.[period]?.[subj.id] || [])
            .filter(g => g !== null && g !== '')
            .map(g => isConcept ? g : Number(g).toFixed(1));

        const partialsHtml = partialsList.length > 0
            ? `<div class="flex flex-wrap justify-center gap-1">${partialsList.map(n => {
                const isBad = isConcept ? n === 'I' : Number(n) < 4.0;
                return `<span class="px-1.5 py-0.5 rounded text-[11px] font-bold ${isBad ? 'bg-red-100 text-red-700' : 'bg-blue-50 text-blue-800'}">${n}</span>`;
            }).join('')}</div>`
            : `<span class="italic text-gray-400">Sin Notas</span>`;

        const cPeriod = formatGradeCell(activeVal, isConcept);

        return `
            <tr class="border-b border-blue-900/20 ${rowBg}">
                <td class="py-1.5 px-3 text-left border-r border-blue-900/20 font-semibold text-gray-900">${subj.name}</td>
                <td class="py-1.5 px-3 text-center border-r border-blue-900/20 text-[11px]">${partialsHtml}</td>
                <td class="py-1.5 px-3 text-center bg-blue-50/40 text-xs ${cPeriod.colorClass}">${cPeriod.text}</td>
            </tr>
        `;
    }).join('');

    const evalResult = evaluateDecreto67Status(student, period);
    const genAvg = evalResult.genAvg;
    const attPct = evalResult.attPct;

    const obsText = getStudentReportObservation(student, period).trim();
    const obsHtmlBlock = obsText
        ? `<div class="text-[11px] text-gray-700 mb-6 bg-gray-50 border border-gray-200 rounded p-2 whitespace-pre-line"><span class="font-bold text-blue-950">Observaciones:</span> ${escapeHtml(obsText)}</div>`
        : '<div class="mb-8"></div>';

    let statusText = 'EN PROCESO';
    let statusBoxClass = 'bg-amber-50 border-amber-400 text-amber-800';

    if (evalResult.hasGrades) {
        if (evalResult.approved) {
            statusText = isAnnual ? 'PROMOVIDO(A)' : 'APROBADO(A)';
            statusBoxClass = 'bg-emerald-50 border-emerald-500 text-emerald-800';
        } else {
            statusText = 'REPROBADO(A)';
            statusBoxClass = 'bg-red-50 border-red-500 text-red-700';
        }
    }

    return `
        <div class="certificate-page p-2 text-xs text-gray-900 bg-white">
            <div class="flex items-center justify-between border-b-4 border-yellow-400 bg-gradient-to-r from-blue-950 via-blue-900 to-blue-800 text-white rounded-t-lg px-4 py-3 mb-4 shadow-xs">
                <div class="flex items-center gap-3.5">
                    <img src="/static/img/garcia.png" alt="Insignia Escuela García Hurtado de Mendoza" class="w-16 h-20 object-contain bg-white p-1 rounded-md shadow-sm" onerror="this.style.display='none'">
                    <div>
                        <h1 class="text-base font-black text-white uppercase tracking-tight">ESCUELA GARCÍA HURTADO DE MENDOZA</h1>
                        <p class="text-[11px] text-yellow-300 font-semibold">Osorno, Región de Los Lagos, Chile • RBD: 7337-7</p>
                    </div>
                </div>
                <div class="text-right text-[10px] leading-tight">
                    <div class="font-extrabold text-yellow-300 uppercase">MINISTERIO DE EDUCACIÓN</div>
                    <div class="font-semibold text-blue-100">República de Chile</div>
                    <div class="inline-block bg-yellow-400 text-blue-950 font-black px-2 py-0.5 rounded mt-1.5">AÑO ESCOLAR ${year}</div>
                </div>
            </div>

            <div class="text-center mb-3">
                <h2 class="inline-block font-black text-base uppercase tracking-wide text-blue-950 border-b-2 border-yellow-400 pb-0.5">${periodTitle}</h2>
            </div>

            <div class="border-l-4 border-blue-800 bg-blue-50/70 p-2.5 mb-4 text-[10px] leading-relaxed text-gray-800 text-justify rounded-r">
                RECONOCIDO OFICIALMENTE POR EL MINISTERIO DE EDUCACIÓN DE LA REPÚBLICA DE CHILE SEGÚN Res.Rec. Oficial/doc Traspaso N° 9965 del año 1981 ROL BASE DE DATOS N° 7337 - 7 OTORGA EL PRESENTE CERTIFICADO DE CALIFICACIONES ANUALES Y SITUACION FINAL A DON(A) <strong class="text-blue-950 uppercase">${escapeHtml(student.name)}</strong> RUN: <strong class="text-blue-950">${escapeHtml(student.rut || 'Sin registro')}</strong> DEL CURSO <strong class="text-blue-950 uppercase">${gradeLabel}</strong> DE ENSEÑANZA BÁSICA DE ACUERDO AL PLAN Y PROGRAMAS DE ESTUDIOS APROBADOS POR DECRETO O RESOL. EXENTA N° 2960 DEL AÑO 2012 Y REGLAMENTO DE EVALUACION Y PROMOCION DTO.EXENTO N°67 DE 2018.
            </div>

            <div class="grid grid-cols-2 gap-x-6 gap-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-3 mb-4 text-xs">
                <div class="border-b border-dotted border-slate-300 pb-1">
                    <span class="font-bold text-blue-950">Estudiante:</span> <span class="uppercase font-semibold">${escapeHtml(student.name)}</span>
                </div>
                <div class="border-b border-dotted border-slate-300 pb-1">
                    <span class="font-bold text-blue-950">RUN:</span> <span class="font-mono font-semibold">${escapeHtml(student.rut || 'Sin registro')}</span>
                </div>
                <div class="border-b border-dotted border-slate-300 pb-1">
                    <span class="font-bold text-blue-950">Curso:</span> <span class="font-semibold">${gradeLabel}</span>
                </div>
                <div class="border-b border-dotted border-slate-300 pb-1">
                    <span class="font-bold text-blue-950">Período Académico:</span> <span class="font-semibold text-blue-800">${periodLabel}</span>
                </div>
                <div class="pb-0.5">
                    <span class="font-bold text-blue-950">Profesor(a) Jefe:</span> <span class="font-semibold">${escapeHtml(headTeacher)}</span>
                </div>
                <div class="pb-0.5">
                    <span class="font-bold text-blue-950">Establecimiento:</span> <span class="font-semibold">Escuela García Hurtado de Mendoza</span>
                </div>
            </div>

            <h3 class="font-extrabold text-xs text-blue-950 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-yellow-400 inline-block"></span> Calificaciones de Plan de Estudios
            </h3>
            <table class="w-full border border-blue-900 border-collapse mb-3 text-xs rounded overflow-hidden">
                <thead>${tableHeadHtml}</thead>
                <tbody>${rowsHtml}</tbody>
            </table>

            <div class="grid grid-cols-2 gap-3 mb-2">
                <div class="border-2 border-blue-900 bg-blue-50 rounded-lg px-3 py-2 font-black text-xs uppercase text-blue-950 flex items-center justify-between">
                    <span>PROMEDIO GENERAL PLANILLA (*):</span>
                    <span class="text-blue-700 text-base">${genAvg !== null ? genAvg.toFixed(1) : '-'}</span>
                </div>
                <div class="border-2 border-emerald-700 bg-emerald-50 rounded-lg px-3 py-2 font-black text-xs uppercase text-emerald-950 flex items-center justify-between">
                    <span>ASISTENCIA ACUMULADA:</span>
                    <span class="${attPct >= 85 ? 'text-emerald-700' : 'text-red-600'} text-base">${attPct}%</span>
                </div>
            </div>

            <p class="text-[10px] italic text-gray-600 mb-3">
                (*) Según Reglamento Decreto Exento N° 67 de 2018: promueve con 0 ramos reprobados (≥4,0), 1 ramo reprobado con promedio general ≥4,5, o 2 ramos reprobados con promedio general ≥5,0, más asistencia ≥85%. Orientación y Religión no inciden en el promedio.
            </p>

            <div class="border-2 rounded-lg px-3 py-2 font-black text-xs uppercase mb-3 ${statusBoxClass}">
                <div>SITUACIÓN FINAL ACADÉMICA: <span class="text-sm ml-1">${statusText}</span></div>
                ${evalResult.reason ? `<div class="text-[10px] font-semibold normal-case mt-0.5">Observación Dto. 67: ${escapeHtml(evalResult.reason)}</div>` : ''}
            </div>

            ${obsHtmlBlock}

            <div class="grid grid-cols-2 gap-12 pt-8 text-center text-[11px]">
                <div>
                    <div class="border-t-2 border-blue-950 pt-1 font-bold text-blue-950">${escapeHtml(headTeacher)}</div>
                    <div class="text-gray-600">Profesor(a) Jefe</div>
                </div>
                <div>
                    <div class="border-t-2 border-blue-950 pt-1 font-bold text-blue-950">Dirección / UTP</div>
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
    updateStatusToggleUI(student);
    syncReportObservationInput(student);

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

    const headers = SUBJECTS.map(s => `<th class="border border-blue-800 px-1 py-1.5 text-[9px] text-center">${s.name.slice(0, 6)}.</th>`).join('');

    const rows = filtered.map((st, i) => {
        const cells = SUBJECTS.map(subj => {
            const val = period === 'ANUAL'
                ? getStudentAnnualSubjectAverage(st.id, subj.id)
                : getStudentSubjectAverage(st.id, subj.id, period);
            const disp = val === null ? '-' : (subj.type === 'concept' ? val : Number(val).toFixed(1));
            const bad = val !== null && (subj.type === 'concept' ? val === 'I' : Number(val) < 4.0);
            return `<td class="border border-gray-300 px-1 py-1 text-center text-[10px] ${bad ? 'text-red-600 font-bold' : ''}">${disp}</td>`;
        }).join('');

        const evalRes = evaluateDecreto67Status(st, period);
        const gen = evalRes.genAvg;
        const attPct = evalRes.attPct;

        let sitLabel = '-';
        let sitClass = 'text-gray-500';
        if (evalRes.hasGrades) {
            if (evalRes.approved) {
                sitLabel = period === 'ANUAL' ? 'PROM.' : 'APROB.';
                sitClass = 'text-emerald-700 font-black';
            } else {
                sitLabel = 'REPROB.';
                sitClass = 'text-red-600 font-black';
            }
        }

        return `
            <tr class="${i % 2 === 1 ? 'bg-slate-50' : 'bg-white'}">
                <td class="border border-gray-300 px-1 py-1 text-center text-[10px] font-bold text-gray-500">${i + 1}</td>
                <td class="border border-gray-300 px-2 py-1 text-left text-[10px] font-semibold uppercase">${escapeHtml(st.name)}</td>
                ${cells}
                <td class="border border-gray-300 px-1 py-1 text-center text-[10px] font-black bg-blue-50 text-blue-900">${gen !== null ? gen.toFixed(1) : '-'}</td>
                <td class="border border-gray-300 px-1 py-1 text-center text-[10px] font-bold ${attPct < 85 ? 'text-red-600' : 'text-emerald-700'}">${attPct}%</td>
                <td class="border border-gray-300 px-1 py-1 text-center text-[9px] ${sitClass}">${sitLabel}</td>
            </tr>
        `;
    }).join('');

    printArea.innerHTML = `
        <div class="p-2">
            <div class="flex items-center justify-between border-b-4 border-yellow-400 bg-blue-950 text-white rounded-t-lg px-4 py-2.5 mb-3">
                <div class="flex items-center gap-3">
                    <img src="/static/img/garcia.png" alt="Logo" class="w-12 h-14 object-contain bg-white p-0.5 rounded" onerror="this.style.display='none'">
                    <div>
                        <h1 class="text-sm font-black text-white uppercase">Escuela García Hurtado de Mendoza</h1>
                        <p class="text-[10px] text-yellow-300 font-semibold">Osorno, Región de Los Lagos, Chile • RBD: 7337-7</p>
                    </div>
                </div>
                <div class="text-right text-[10px] font-bold">
                    <div class="text-yellow-300">MINISTERIO DE EDUCACIÓN</div>
                    <div>ACTA OFICIAL ${year}</div>
                </div>
            </div>
            <h2 class="text-xs font-black text-blue-950 text-center mb-3 uppercase">ACTA DE CALIFICACIONES Y ASISTENCIA • ${gradeLabel} • ${periodLabel} ${year}</h2>
            <table class="w-full border-collapse border border-blue-900">
                <thead>
                    <tr class="bg-blue-900 text-white">
                        <th class="border border-blue-800 px-1 py-1.5 text-[9px]">N°</th>
                        <th class="border border-blue-800 px-2 py-1.5 text-left text-[9px]">Estudiante</th>
                        ${headers}
                        <th class="border border-blue-800 px-1 py-1.5 text-[9px] bg-blue-950 text-yellow-300">PROM</th>
                        <th class="border border-blue-800 px-1 py-1.5 text-[9px] bg-blue-950 text-yellow-300">ASIST</th>
                        <th class="border border-blue-800 px-1 py-1.5 text-[9px] bg-blue-950 text-yellow-300">SITUACIÓN</th>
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

    const headerRow = ['N°', 'Nombre', 'RUT', ...SUBJECTS.map(s => s.name), 'Promedio General', '% Asistencia', 'Situación Dto. 67'];
    const csvRows = [headerRow.join(';')];

    filtered.forEach((st, idx) => {
        const subjectVals = SUBJECTS.map(subj => {
            const val = period === 'ANUAL'
                ? getStudentAnnualSubjectAverage(st.id, subj.id)
                : getStudentSubjectAverage(st.id, subj.id, period);
            if (val === null) return '';
            return subj.type === 'concept' ? val : Number(val).toFixed(1).replace('.', ',');
        });

        const ev = evaluateDecreto67Status(st, period);
        const situacion = !ev.hasGrades ? 'En proceso' : (ev.approved ? 'Promovido/Aprobado' : `Reprobado (${ev.reason})`);

        const row = [
            idx + 1,
            `"${st.name}"`,
            st.rut || '',
            ...subjectVals,
            ev.genAvg !== null ? ev.genAvg.toFixed(1).replace('.', ',') : '',
            `${ev.attPct}%`,
            `"${situacion}"`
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

// ==========================================
// EXPORTACIÓN SIGE MINEDUC (EX4.txt y EX5.txt)
// ==========================================

const SIGE_SUBJECT_LIST = [
    { id: 'lenguaje', label: 'Lenguaje y Com. / Lengua y Lit.', type: 'numeric' },
    { id: 'mapuzugun', label: 'Lengua Indígena (Mapuzugun)', type: 'numeric' },
    { id: 'matematica', label: 'Matemática', type: 'numeric' },
    { id: 'ingles', label: 'Idioma Extranjero: Inglés', type: 'numeric' },
    { id: 'historia', label: 'Historia, Geografía y Cs. Soc.', type: 'numeric' },
    { id: 'ciencias', label: 'Ciencias Naturales', type: 'numeric' },
    { id: 'artes', label: 'Artes Visuales', type: 'numeric' },
    { id: 'musica', label: 'Música', type: 'numeric' },
    { id: 'edfisica', label: 'Educación Física y Salud', type: 'numeric' },
    { id: 'tecnologia', label: 'Tecnología', type: 'numeric' },
    { id: 'orientacion', label: 'Orientación (Concepto)', type: 'concept' },
    { id: 'religion', label: 'Religión (Concepto)', type: 'concept' }
];

function parseSigeRut(rutStr) {
    if (!rutStr) return null;
    const clean = String(rutStr).replace(/\./g, '').replace(/\s+/g, '').toUpperCase();
    if (!clean) return null;

    let body = '';
    let dv = '';

    if (clean.includes('-')) {
        const parts = clean.split('-');
        body = parts[0].replace(/\D/g, '');
        dv = (parts[1] || '').slice(0, 1);
    } else if (clean.length >= 2) {
        body = clean.slice(0, -1).replace(/\D/g, '');
        dv = clean.slice(-1);
    }

    if (!body || !dv) return null;
    return { body, dv };
}

function getSigeExportConfigAndStudents() {
    const scope = document.getElementById('sige-export-scope')?.value || 'CURRENT';
    const letter = (document.getElementById('sige-course-letter')?.value || 'A').trim().toUpperCase() || 'A';
    const year = state.schoolYear || 2026;
    const currentGrade = state.currentGrade || '1B';

    let list = [];
    if (scope === 'ALL') {
        const gradeOrder = ['1B', '2B', '3B', '4B', '5B', '6B', '7B', '8B'];
        gradeOrder.forEach(g => {
            const inGrade = (state.students || [])
                .filter(s => (s.grade || '1B') === g)
                .sort((a, b) => a.name.localeCompare(b.name, 'es'));
            list.push(...inGrade);
        });
    } else {
        list = getFilteredStudents();
    }

    return { scope, letter, year, currentGrade, students: list };
}

function triggerTxtDownload(lines, filename) {
    const content = lines.join('\r\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

function openSigeEx4Modal() {
    const cfg = getSigeExportConfigAndStudents();
    if (cfg.students.length === 0) {
        showToast('No hay estudiantes para generar EX4.txt.', 'error');
        return;
    }

    const modal = document.getElementById('sige-ex4-modal');
    const planInput = document.getElementById('sige-modal-plan-code');
    const grid = document.getElementById('sige-modal-subjects-grid');
    const badge = document.getElementById('sige-modal-target-badge');
    if (!modal || !planInput || !grid) return;

    const gradeLabel = GRADE_LABELS[cfg.currentGrade] || '1° Año Básico';
    if (badge) {
        badge.textContent = cfg.scope === 'ALL'
            ? `Toda la escuela (${cfg.year})`
            : `${gradeLabel} ${cfg.letter} (${cfg.year})`;
    }

    // Siempre limpio e ingreso 100% manual en cada apertura
    planInput.value = '';
    grid.innerHTML = SIGE_SUBJECT_LIST.map(subj => `
        <div class="flex items-center justify-between gap-2 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5">
            <label for="sige-subj-code-${subj.id}" class="text-xs font-semibold text-gray-800 truncate" title="${subj.label}">
                ${subj.label}
            </label>
            <input
                type="text"
                id="sige-subj-code-${subj.id}"
                data-subject-id="${subj.id}"
                value=""
                autocomplete="off"
                placeholder="Código"
                class="w-24 px-2 py-1 border border-gray-300 rounded text-xs font-mono font-bold text-center text-blue-900 focus:ring-2 focus:ring-amber-500 focus:outline-none shrink-0"
            >
        </div>
    `).join('');

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (typeof lucide !== 'undefined') lucide.createIcons();
    setTimeout(() => planInput.focus(), 50);
}

function closeSigeEx4Modal() {
    const modal = document.getElementById('sige-ex4-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function clearSigeEx4Inputs() {
    const planInput = document.getElementById('sige-modal-plan-code');
    if (planInput) planInput.value = '';
    SIGE_SUBJECT_LIST.forEach(subj => {
        const el = document.getElementById(`sige-subj-code-${subj.id}`);
        if (el) el.value = '';
    });
    if (planInput) planInput.focus();
}

function generateAndDownloadSigeEx4(event) {
    event.preventDefault();

    const planCode = (document.getElementById('sige-modal-plan-code')?.value || '').trim();
    if (!planCode) {
        showToast('Debes ingresar el Código de Plan de Estudios.', 'error');
        return;
    }

    const activeSubjects = [];
    SIGE_SUBJECT_LIST.forEach(subj => {
        const rawCode = (document.getElementById(`sige-subj-code-${subj.id}`)?.value || '').trim();
        if (rawCode !== '') {
            activeSubjects.push({ ...subj, code: rawCode });
        }
    });

    if (activeSubjects.length === 0) {
        showToast('Debes ingresar el código de al menos una asignatura.', 'error');
        return;
    }

    const cfg = getSigeExportConfigAndStudents();
    const lines = [];
    const missingRut = [];

    cfg.students.forEach(st => {
        const rutParts = parseSigeRut(st.rut);
        if (!rutParts) {
            missingRut.push(st.name);
            return;
        }

        const gradoNum = String(st.grade || '1B').replace(/\D/g, '') || '1';

        activeSubjects.forEach(subj => {
            const anual = getStudentAnnualSubjectAverage(st.id, subj.id);
            let numCol = '';
            let conceptCol = '';

            if (subj.type === 'concept') {
                conceptCol = anual || 'B';
            } else {
                const val = anual !== null && !isNaN(Number(anual)) ? Number(anual) : 4.0;
                numCol = Number.isInteger(val) ? String(val) : val.toFixed(1);
            }

            const row = [
                '4',
                '7337',
                '7',
                '110',
                gradoNum,
                cfg.letter,
                String(cfg.year),
                rutParts.body,
                rutParts.dv,
                planCode,
                planCode,
                subj.code,
                numCol,
                conceptCol
            ];
            lines.push(row.join('\t'));
        });
    });

    if (lines.length === 0) {
        showToast('Ningún estudiante tiene RUT válido para exportar a SIGE.', 'error');
        return;
    }

    const suffix = cfg.scope === 'ALL' ? 'TODOS' : `${cfg.currentGrade.replace('B', '')}${cfg.letter}`;
    triggerTxtDownload(lines, `EX4_${cfg.year}_${suffix}.txt`);
    closeSigeEx4Modal();

    if (missingRut.length > 0) {
        showToast(`EX4.txt descargado (${missingRut.length} alumno(s) omitido(s) por no tener RUT).`, 'info');
    } else {
        showToast(`Archivo EX4_${cfg.year}_${suffix}.txt descargado para SIGE.`, 'success');
    }
}

function downloadSigeEx5() {
    const cfg = getSigeExportConfigAndStudents();
    if (cfg.students.length === 0) {
        showToast('No hay estudiantes para generar EX5.txt.', 'error');
        return;
    }

    const lines = [];
    const missingRut = [];

    cfg.students.forEach(st => {
        const rutParts = parseSigeRut(st.rut);
        if (!rutParts) {
            missingRut.push(st.name);
            return;
        }

        const gradoNum = String(st.grade || '1B').replace(/\D/g, '') || '1';
        const evalRes = evaluateDecreto67Status(st, 'ANUAL');

        const avgVal = evalRes.genAvg !== null ? Number(evalRes.genAvg) : 4.0;
        const avgStr = Number.isInteger(avgVal) ? String(avgVal) : avgVal.toFixed(1);
        const attStr = String(Math.round(evalRes.attPct ?? 100));
        const statusFlag = evalRes.approved ? 'P' : 'R';

        const row = [
            '5',
            '7337',
            '7',
            '110',
            gradoNum,
            cfg.letter,
            String(cfg.year),
            rutParts.body,
            rutParts.dv,
            avgStr,
            attStr,
            '',
            statusFlag,
            '1'
        ];
        lines.push(row.join('\t'));
    });

    if (lines.length === 0) {
        showToast('Ningún estudiante tiene RUT válido para exportar a SIGE.', 'error');
        return;
    }

    const suffix = cfg.scope === 'ALL' ? 'TODOS' : `${cfg.currentGrade.replace('B', '')}${cfg.letter}`;
    triggerTxtDownload(lines, `EX5_${cfg.year}_${suffix}.txt`);

    if (missingRut.length > 0) {
        showToast(`EX5.txt descargado (${missingRut.length} alumno(s) omitido(s) por no tener RUT).`, 'info');
    } else {
        showToast(`Archivo EX5_${cfg.year}_${suffix}.txt descargado para SIGE.`, 'success');
    }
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
