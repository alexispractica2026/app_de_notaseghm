let __deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    __deferredInstallPrompt = e;
});

async function installOrDownloadDesktopApp() {
    if (__deferredInstallPrompt) {
        __deferredInstallPrompt.prompt();
        const { outcome } = await __deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') {
            showToast('Aplicación instalada en tu escritorio.', 'success');
        }
        __deferredInstallPrompt = null;
        return;
    }

    window.location.href = '/descargar-app-escritorio';
    showToast('Descargando lanzador de escritorio (Calificaciones_GHM_Escritorio.bat)...', 'info');
}

document.addEventListener('DOMContentLoaded', async () => {
    const workspaceSection = document.querySelector('main section');
    if (workspaceSection) {
        ['tab-content-alumnos', 'tab-content-calificaciones', 'tab-content-asistencia', 'tab-content-informes', 'tab-content-exportar'].forEach(id => {
            const pane = document.getElementById(id);
            if (pane && pane.parentElement !== workspaceSection) {
                workspaceSection.appendChild(pane);
            }
        });
    }

    await fetchInitialState();
    populateSubjectSelectors();
    renderAll();

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            const activeTag = document.activeElement?.tagName;
            if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
                e.preventDefault();
                undoLastChange();
            }
        }
    });
});

function populateSubjectSelectors() {
    const optionsHtml = SUBJECTS.map(s => {
        const allowed = canEditSubject(s.id);
        return `<option value="${s.id}">${allowed ? s.name : `🔒 ${s.name} (Solo lectura)`}</option>`;
    }).join('');

    ['global-subject-selector', 'subject-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = optionsHtml;
    });

    const editGradeSel = document.getElementById('edit-student-grade');
    if (editGradeSel) {
        editGradeSel.innerHTML = Object.entries(GRADE_LABELS)
            .map(([val, label]) => `<option value="${val}">${label}</option>`)
            .join('');
    }
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.add('hidden');
        pane.style.display = 'none';
    });
    const targetPane = document.getElementById(`tab-content-${tabName}`);
    if (targetPane) {
        targetPane.classList.remove('hidden');
        targetPane.style.display = 'block';
    }

    document.querySelectorAll('#main-nav button').forEach(btn => {
        btn.classList.remove('bg-blue-50', 'text-blue-700');
        btn.classList.add('text-gray-600', 'hover:bg-gray-50');
    });

    const activeBtn = document.getElementById(`tab-btn-${tabName}`);
    if (activeBtn) {
        activeBtn.classList.remove('text-gray-600', 'hover:bg-gray-50');
        activeBtn.classList.add('bg-blue-50', 'text-blue-700');
    }

    if (tabName === 'calificaciones' && typeof renderGradeMatrix === 'function') renderGradeMatrix();
    if (tabName === 'asistencia' && typeof renderAttendanceTable === 'function') renderAttendanceTable();
    if (tabName === 'informes') {
        if (typeof populateReportStudentSelector === 'function') populateReportStudentSelector();
        if (typeof generateReport === 'function') generateReport();
    }

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function selectGrade(gradeCode) {
    state.currentGrade = gradeCode || '1B';
    syncState();
    renderAll();
}

function changeGrade(gradeCode) {
    selectGrade(gradeCode);
}

function changeCourse(gradeCode) {
    selectGrade(gradeCode);
}

function changeGlobalSubject(subjectId) {
    state.currentSubject = subjectId || 'lenguaje';
    ['global-subject-selector', 'subject-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = state.currentSubject;
    });
    syncState();
    renderGradeMatrix();
}

function changeSubject(subjectId) {
    changeGlobalSubject(subjectId);
}

function updateCourseHeadTeacher(teacherName) {
    if (!state.headTeachers) state.headTeachers = {};
    state.headTeachers[state.currentGrade] = teacherName.trim();
    syncState();
    if (typeof generateReport === 'function') generateReport();
    showToast('Profesor(a) Jefe actualizado.', 'success');
}

function checkStudentDecreto67InBucket(student, sourceBucket) {
    const originalStudents = state.students;
    const originalGrades = state.grades;
    const originalYear = state.schoolYear;

    state.students = sourceBucket.students || [];
    state.grades = sourceBucket.grades || {};

    let result = { approved: true, genAvg: null, attPct: 100, reason: '' };
    try {
        if (typeof evaluateDecreto67Status === 'function') {
            result = evaluateDecreto67Status(student, 'ANUAL');
        }
    } finally {
        state.students = originalStudents;
        state.grades = originalGrades;
        state.schoolYear = originalYear;
    }

    return result;
}

let __promoModalState = {
    sourceYear: 2026,
    targetYear: 2027,
    items: []
};

function openPromotionModal(sourceYear, targetYear, defaultScope = 'CURRENT') {
    saveActiveYearToBucket();
    const sourceBucket = state.yearsData?.[String(sourceYear)];

    if (!sourceBucket || !Array.isArray(sourceBucket.students) || sourceBucket.students.length === 0) {
        showToast(`No hay estudiantes registrados en el año ${sourceYear} para promover a ${targetYear}.`, 'error');
        return;
    }

    if (!state.yearsData[String(targetYear)]) {
        state.yearsData[String(targetYear)] = {
            students: [],
            grades: {},
            headTeachers: {}
        };
    }

    const targetBucket = state.yearsData[String(targetYear)];
    const existingKeys = new Set(
        (targetBucket.students || []).map(s =>
            (s.rut && s.rut.trim()) ? `rut:${s.rut.trim().toLowerCase()}` : `name:${s.name.trim().toLowerCase()}`
        )
    );

    const gradeOrder = ['1B', '2B', '3B', '4B', '5B', '6B', '7B', '8B'];
    const sortedSourceStudents = [...sourceBucket.students].sort((a, b) => {
        const ga = gradeOrder.indexOf(a.grade || '1B');
        const gb = gradeOrder.indexOf(b.grade || '1B');
        if (ga !== gb) return ga - gb;
        return a.name.localeCompare(b.name, 'es');
    });

    const items = sortedSourceStudents.map(st => {
        const key = (st.rut && st.rut.trim())
            ? `rut:${st.rut.trim().toLowerCase()}`
            : `name:${st.name.trim().toLowerCase()}`;
        const evalRes = checkStudentDecreto67InBucket(st, sourceBucket);
        return {
            student: st,
            key,
            evalRes,
            approved: Boolean(evalRes.approved),
            alreadyProcessed: existingKeys.has(key)
        };
    });

    __promoModalState = { sourceYear, targetYear, items };

    const titleEl = document.getElementById('promo-years-title');
    if (titleEl) titleEl.textContent = `${sourceYear} → ${targetYear}`;

    const prevLabel = document.getElementById('promo-prev-year-label');
    if (prevLabel) prevLabel.textContent = sourceYear;

    const colPrev = document.getElementById('promo-col-prev-year');
    if (colPrev) colPrev.textContent = sourceYear;

    document.querySelectorAll('.promo-target-year-text').forEach(el => {
        el.textContent = targetYear;
    });

    const filterSel = document.getElementById('promo-grade-filter');
    if (filterSel) {
        const currentGradeLabel = GRADE_LABELS[state.currentGrade || '1B'] || 'Curso activo';
        filterSel.options[0].textContent = `Curso activo (${currentGradeLabel})`;
        filterSel.value = defaultScope;
    }

    renderPromotionModalList();

    const modal = document.getElementById('promotion-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function closePromotionModal() {
    const modal = document.getElementById('promotion-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function getFilteredPromotionItems() {
    const filterVal = document.getElementById('promo-grade-filter')?.value || 'CURRENT';
    const activeGrade = state.currentGrade || '1B';

    return __promoModalState.items.filter(item => {
        const stGrade = item.student.grade || '1B';
        if (filterVal === 'ALL') return true;
        if (filterVal === 'CURRENT') return stGrade === activeGrade;
        return stGrade === filterVal;
    });
}

function togglePromotionStudentDecision(idx, approvedVal) {
    if (__promoModalState.items[idx]) {
        __promoModalState.items[idx].approved = approvedVal;
        renderPromotionModalList();
    }
}

function setAllPromotionDecisions(approvedVal) {
    const visibleItems = getFilteredPromotionItems();
    visibleItems.forEach(item => {
        if (!item.alreadyProcessed) {
            item.approved = approvedVal;
        }
    });
    renderPromotionModalList();
}

function renderPromotionModalList() {
    const tbody = document.getElementById('promo-students-tbody');
    const summaryEl = document.getElementById('promo-summary-text');
    if (!tbody) return;

    const { sourceYear, targetYear } = __promoModalState;
    const visibleItems = getFilteredPromotionItems();

    if (visibleItems.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="px-4 py-8 text-center text-gray-500">
                    No hay estudiantes registrados en este curso del año ${sourceYear}.
                </td>
            </tr>
        `;
        if (summaryEl) summaryEl.textContent = '0 estudiantes en selección';
        return;
    }

    let countApprove = 0;
    let countRepeat = 0;
    let countGrad = 0;

    tbody.innerHTML = visibleItems.map((item, visibleIdx) => {
        const globalIdx = __promoModalState.items.indexOf(item);
        const st = item.student;
        const origGrade = st.grade || '1B';
        const origLabel = GRADE_LABELS[origGrade] || origGrade;

        let destText = '';
        let destBadgeClass = '';

        if (item.alreadyProcessed) {
            destText = 'Ya registrado en ' + targetYear;
            destBadgeClass = 'bg-gray-100 text-gray-500';
        } else if (!item.approved) {
            destText = `Repite en ${origLabel}`;
            destBadgeClass = 'bg-red-100 text-red-800 border border-red-200';
            countRepeat++;
        } else {
            const nextCode = NEXT_GRADE_MAP[origGrade];
            if (!nextCode) {
                destText = 'Egresa de 8° Básico';
                destBadgeClass = 'bg-purple-100 text-purple-800 border border-purple-200';
                countGrad++;
            } else {
                destText = `Pasa a ${GRADE_LABELS[nextCode] || nextCode}`;
                destBadgeClass = 'bg-emerald-100 text-emerald-800 border border-emerald-200';
                countApprove++;
            }
        }

        const avgTxt = item.evalRes.genAvg !== null ? Number(item.evalRes.genAvg).toFixed(1) : '-';
        const attTxt = `${item.evalRes.attPct ?? 100}%`;

        const controlsHtml = item.alreadyProcessed
            ? `<span class="text-[11px] font-semibold text-gray-400 italic">Procesado</span>`
            : `
                <div class="inline-flex rounded-lg border border-gray-300 bg-gray-100 p-0.5" role="group">
                    <button type="button" onclick="togglePromotionStudentDecision(${globalIdx}, true)"
                        class="px-2 py-1 text-[11px] font-bold rounded-md transition ${item.approved ? 'bg-emerald-600 text-white shadow-2xs' : 'text-gray-600 hover:bg-white'}">
                        Aprobar
                    </button>
                    <button type="button" onclick="togglePromotionStudentDecision(${globalIdx}, false)"
                        class="px-2 py-1 text-[11px] font-bold rounded-md transition ${!item.approved ? 'bg-red-600 text-white shadow-2xs' : 'text-gray-600 hover:bg-white'}">
                        Desaprobar
                    </button>
                </div>
            `;

        return `
            <tr class="${visibleIdx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}">
                <td class="px-3 py-2 text-center font-bold text-gray-500">${visibleIdx + 1}</td>
                <td class="px-3 py-2 font-semibold text-gray-900 uppercase">${escapeHtml(st.name)}</td>
                <td class="px-3 py-2 text-center font-bold text-blue-900">${origLabel}</td>
                <td class="px-3 py-2 text-center text-gray-600">${avgTxt} • ${attTxt}</td>
                <td class="px-3 py-2 text-center">${controlsHtml}</td>
                <td class="px-3 py-2 text-center">
                    <span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${destBadgeClass}">
                        ${destText}
                    </span>
                </td>
            </tr>
        `;
    }).join('');

    if (summaryEl) {
        summaryEl.textContent = `A procesar: ${countApprove} promueven • ${countRepeat} repiten mismo curso • ${countGrad} egresan`;
    }
}

function confirmPromotionModal() {
    const { sourceYear, targetYear } = __promoModalState;
    const visibleItems = getFilteredPromotionItems();
    const pendingItems = visibleItems.filter(item => !item.alreadyProcessed);

    if (pendingItems.length === 0) {
        showToast(`Todos los alumnos seleccionados ya estaban registrados en ${targetYear}.`, 'info');
        closePromotionModal();
        return;
    }

    pushHistorySnapshot();

    const sourceBucket = state.yearsData?.[String(sourceYear)] || {};
    const targetBucket = state.yearsData[String(targetYear)];

    let promoted = 0;
    let repeated = 0;
    let graduated = 0;

    pendingItems.forEach((item, idx) => {
        const st = item.student;
        let destGrade = null;

        if (!item.approved) {
            destGrade = st.grade;
            repeated++;
        } else {
            destGrade = NEXT_GRADE_MAP[st.grade];
            if (!destGrade) {
                graduated++;
                return;
            }
            promoted++;
        }

        const newId = `stu_${targetYear}_${idx}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        targetBucket.students.push({
            id: newId,
            name: st.name,
            rut: st.rut || '',
            grade: destGrade,
            attendanceCalendar: {},
            attendanceObs: { S1: '', S2: '' }
        });
        targetBucket.grades[newId] = { S1: {}, S2: {} };
    });

    if (!targetBucket.headTeachers || Object.keys(targetBucket.headTeachers).length === 0) {
        targetBucket.headTeachers = { ...(sourceBucket.headTeachers || {}) };
    }

    state.schoolYear = targetYear;
    if (state.currentAttendanceMonth && state.currentAttendanceMonth.includes('-')) {
        const monthPart = state.currentAttendanceMonth.split('-')[1] || '03';
        state.currentAttendanceMonth = `${targetYear}-${monthPart}`;
    } else {
        state.currentAttendanceMonth = `${targetYear}-03`;
    }

    loadYearFromBucket(targetYear);
    syncState();
    renderAll();
    closePromotionModal();

    showToast(`Promoción ${sourceYear}→${targetYear}: ${promoted} promovidos, ${repeated} repiten curso, ${graduated} egresados.`, 'success');
}

function triggerManualPromotion() {
    saveActiveYearToBucket();
    const sourceYear = Number(state.schoolYear || 2026);
    const targetYear = sourceYear + 1;
    openPromotionModal(sourceYear, targetYear, 'CURRENT');
}

function changeSchoolYear(newYear) {
    const parsed = parseInt(newYear, 10);
    if (isNaN(parsed) || parsed < 2000 || parsed > 2099) {
        showToast('Año escolar inválido.', 'error');
        renderAll();
        return;
    }

    if (parsed === Number(state.schoolYear)) return;

    saveActiveYearToBucket();

    const prevYear = parsed - 1;
    const targetBucket = state.yearsData?.[String(parsed)];
    const prevBucket = state.yearsData?.[String(prevYear)];

    const targetHasStudents = targetBucket && Array.isArray(targetBucket.students) && targetBucket.students.length > 0;
    const prevHasStudents = prevBucket && Array.isArray(prevBucket.students) && prevBucket.students.length > 0;

    state.schoolYear = parsed;
    loadYearFromBucket(parsed);

    if (state.currentAttendanceMonth && state.currentAttendanceMonth.includes('-')) {
        const monthPart = state.currentAttendanceMonth.split('-')[1] || '03';
        state.currentAttendanceMonth = `${parsed}-${monthPart}`;
    } else {
        state.currentAttendanceMonth = `${parsed}-03`;
    }

    syncState();
    renderAll();
    showToast(`Año escolar activo: ${parsed}.`, 'info');

    if (!targetHasStudents && prevHasStudents) {
        openPromotionModal(prevYear, parsed, 'CURRENT');
    }
}

function renderAll() {
    const gradeCode = state.currentGrade || '1B';
    const gradeLabel = GRADE_LABELS[gradeCode] || '1° Año Básico';
    const year = state.schoolYear || 2026;

    document.querySelectorAll('.current-grade-text').forEach(el => {
        el.textContent = gradeLabel;
    });

    document.querySelectorAll('.current-school-year-text').forEach(el => {
        el.textContent = year;
    });

    const gradeSel = document.getElementById('global-grade-selector');
    if (gradeSel) gradeSel.value = gradeCode;

    ['global-year-selector', 'report-year-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = year;
    });

    ['global-subject-selector', 'subject-selector'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = state.currentSubject || 'lenguaje';
    });

    const headSelect = document.getElementById('global-head-teacher');
    if (headSelect) {
        const loggedUser = document.getElementById('header-teacher-badge')?.textContent?.trim() || '';
        const savedTeacher = (state.headTeachers && state.headTeachers[gradeCode]) || '';
        const availableOptions = Array.from(headSelect.options).map(opt => opt.value);

        if (savedTeacher && availableOptions.includes(savedTeacher)) {
            headSelect.value = savedTeacher;
        } else if (loggedUser && availableOptions.includes(loggedUser)) {
            headSelect.value = loggedUser;
            if (!state.headTeachers) state.headTeachers = {};
            state.headTeachers[gradeCode] = loggedUser;
        }
    }

    if (typeof renderStudentsList === 'function') renderStudentsList();
    if (typeof renderGradeMatrix === 'function') renderGradeMatrix();
    if (typeof renderAttendanceTable === 'function') renderAttendanceTable();
    if (typeof populateReportStudentSelector === 'function') populateReportStudentSelector();
    if (typeof generateReport === 'function') generateReport();
    if (typeof updateUndoButton === 'function') updateUndoButton();

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function loadDemoData() {
    const year = state.schoolYear || 2026;
    if (!confirm(`¿Cargar alumnos y notas de ejemplo en el curso actual del año ${year}?`)) return;
    pushHistorySnapshot();

    const gradeCode = state.currentGrade || '1B';
    const demoStudents = [
        { id: `stu_${year}_${Date.now()}_1`, name: 'Alarcón Muñoz, Sofía Valentina', rut: '24.512.340-1', grade: gradeCode, attendanceCalendar: {}, attendanceObs: { S1: '', S2: '' } },
        { id: `stu_${year}_${Date.now()}_2`, name: 'Cárdenas Soto, Benjamín Alonso', rut: '24.689.112-K', grade: gradeCode, attendanceCalendar: {}, attendanceObs: { S1: '', S2: '' } },
        { id: `stu_${year}_${Date.now()}_3`, name: 'Mancilla Vargas, Emilia Ignacia', rut: '24.703.890-5', grade: gradeCode, attendanceCalendar: {}, attendanceObs: { S1: '', S2: '' } },
        { id: `stu_${year}_${Date.now()}_4`, name: 'Oyarzún Pérez, Mateo Sebastián', rut: '24.811.004-3', grade: gradeCode, attendanceCalendar: {}, attendanceObs: { S1: '', S2: '' } }
    ];

    demoStudents.forEach((st) => {
        state.students.push(st);
        state.grades[st.id] = {
            S1: {
                lenguaje: [6.2, 5.8, 6.5, null, null, null, null, null, null, null],
                matematica: [5.5, 6.0, 5.9, null, null, null, null, null, null, null],
                historia: [6.0, 6.3, null, null, null, null, null, null, null, null],
                ciencias: [5.7, 6.1, null, null, null, null, null, null, null, null],
                ingles: [6.4, 6.0, null, null, null, null, null, null, null, null],
                mapuzugun: [6.5, 6.2, null, null, null, null, null, null, null, null],
                artes: [6.8, 7.0, null, null, null, null, null, null, null, null],
                musica: [6.5, 6.7, null, null, null, null, null, null, null, null],
                edfisica: [6.9, 6.8, null, null, null, null, null, null, null, null],
                tecnologia: [6.4, 6.6, null, null, null, null, null, null, null, null],
                religion: ['MB', 'MB', null, null, null, null, null, null, null, null],
                orientacion: ['MB', 'B', null, null, null, null, null, null, null, null]
            },
            S2: {}
        };
    });

    syncState();
    renderAll();
    showToast(`Datos de ejemplo cargados en el año ${year}.`, 'success');
}

function clearSystemData() {
    const year = state.schoolYear || 2026;
    if (!confirm(`⚠️ ¿Estás seguro de borrar TODOS los estudiantes, notas y asistencia del año ${year}?`)) return;
    pushHistorySnapshot();
    state.students = [];
    state.grades = {};
    syncState();
    renderAll();
    showToast(`Datos del año ${year} limpiados.`, 'info');
}
