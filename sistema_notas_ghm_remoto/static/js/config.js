const SUBJECTS = [
    { id: 'lenguaje', name: 'Lenguaje y Comunicación', type: 'numeric' },
    { id: 'matematica', name: 'Matemática', type: 'numeric' },
    { id: 'ciencias', name: 'Ciencias Naturales', type: 'numeric' },
    { id: 'historia', name: 'Historia, Geografía y Cs. Sociales', type: 'numeric' },
    { id: 'ingles', name: 'Idioma Extranjero: Inglés', type: 'numeric' },
    { id: 'mapuzugun', name: 'Lengua Indígena (Mapuzugun)', type: 'numeric' },
    { id: 'artes', name: 'Artes Visuales', type: 'numeric' },
    { id: 'edfisica', name: 'Educación Física y Salud', type: 'numeric' },
    { id: 'tecnologia', name: 'Tecnología', type: 'numeric' },
    { id: 'musica', name: 'Música', type: 'numeric' },
    { id: 'orientacion', name: 'Orientación', type: 'concept' },
    { id: 'religion', name: 'Religión', type: 'concept' }
];

const GRADE_LABELS = {
    '1B': '1° Año Básico',
    '2B': '2° Año Básico',
    '3B': '3° Año Básico',
    '4B': '4° Año Básico',
    '5B': '5° Año Básico',
    '6B': '6° Año Básico',
    '7B': '7° Año Básico',
    '8B': '8° Año Básico'
};

const NEXT_GRADE_MAP = {
    '1B': '2B',
    '2B': '3B',
    '3B': '4B',
    '4B': '5B',
    '5B': '6B',
    '6B': '7B',
    '7B': '8B',
    '8B': null
};

const CONCEPT_VALUES = { 'MB': 6.5, 'B': 5.5, 'S': 4.5, 'I': 3.0 };

function getConceptFromValue(val) {
    if (val >= 6.0) return 'MB';
    if (val >= 5.0) return 'B';
    if (val >= 4.0) return 'S';
    return 'I';
}

let state = {
    schoolYear: 2026,
    currentGrade: '1B',
    currentSubject: 'lenguaje',
    currentSemester: 'S1',
    currentAttendanceMonth: '2026-03',
    assignedSubjects: ['ALL'],
    isAdmin: false,
    yearsData: {},
    headTeachers: {},
    students: [],
    grades: {}
};

let historyStack = [];

function canEditSubject(subjectId) {
    const allowed = Array.isArray(state.assignedSubjects) ? state.assignedSubjects : ['ALL'];
    if (allowed.includes('ALL')) return true;
    return allowed.includes(subjectId);
}

function getSubjectNameById(subjectId) {
    const found = SUBJECTS.find(s => s.id === subjectId);
    return found ? found.name : subjectId;
}

function saveActiveYearToBucket() {
    const y = String(state.schoolYear || 2026);
    if (!state.yearsData) state.yearsData = {};
    state.yearsData[y] = {
        students: state.students || [],
        grades: state.grades || {},
        headTeachers: state.headTeachers || {}
    };
}

function loadYearFromBucket(year) {
    const y = String(year);
    if (!state.yearsData) state.yearsData = {};
    if (!state.yearsData[y]) {
        state.yearsData[y] = {
            students: [],
            grades: {},
            headTeachers: {}
        };
    }
    state.students = state.yearsData[y].students;
    state.grades = state.yearsData[y].grades;
    state.headTeachers = state.yearsData[y].headTeachers;
}

function pushHistorySnapshot() {
    saveActiveYearToBucket();
    historyStack.push(JSON.stringify({
        schoolYear: state.schoolYear,
        yearsData: state.yearsData
    }));
    if (historyStack.length > 30) historyStack.shift();
    updateUndoButton();
}

function updateUndoButton() {
    const btn = document.getElementById('undo-btn');
    const countSpan = document.getElementById('undo-count');
    if (countSpan) countSpan.textContent = historyStack.length;
    if (btn) {
        if (historyStack.length > 0) {
            btn.disabled = false;
            btn.classList.remove('opacity-50', 'cursor-not-allowed');
        } else {
            btn.disabled = true;
            btn.classList.add('opacity-50', 'cursor-not-allowed');
        }
    }
}

function undoLastChange() {
    if (historyStack.length === 0) return;
    const prev = JSON.parse(historyStack.pop());
    if (prev.schoolYear) state.schoolYear = prev.schoolYear;
    state.yearsData = prev.yearsData || {};
    loadYearFromBucket(state.schoolYear);
    updateUndoButton();
    syncState();
    renderAll();
    showToast('Último cambio deshecho.', 'info');
}

function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toast-message');
    const iconEl = document.getElementById('toast-icon');
    if (!toast || !msgEl) return;

    msgEl.textContent = message;
    if (iconEl) {
        if (type === 'error') {
            iconEl.innerHTML = `<i data-lucide="alert-circle" class="w-5 h-5 text-red-400"></i>`;
        } else if (type === 'info') {
            iconEl.innerHTML = `<i data-lucide="info" class="w-5 h-5 text-blue-400"></i>`;
        } else {
            iconEl.innerHTML = `<i data-lucide="check-circle-2" class="w-5 h-5 text-emerald-400"></i>`;
        }
    }

    toast.classList.remove('hidden');
    requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
    });

    if (typeof lucide !== 'undefined') lucide.createIcons();

    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => {
        toast.classList.add('translate-y-2', 'opacity-0');
        setTimeout(() => toast.classList.add('hidden'), 300);
    }, 3500);
}
