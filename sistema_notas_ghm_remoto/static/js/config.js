const SUBJECTS = [
    { id: 'lenguaje', name: 'Lenguaje', type: 'numeric' },
    { id: 'lengua_indigena', name: 'Lengua Indígena', type: 'numeric' },
    { id: 'matematicas', name: 'Matemáticas', type: 'numeric' },
    { id: 'historia', name: 'Historia', type: 'numeric' },
    { id: 'ciencias_naturales', name: 'Ciencias Naturales', type: 'numeric' },
    { id: 'artes_visuales', name: 'Artes Visuales', type: 'numeric' },
    { id: 'musica', name: 'Música', type: 'numeric' },
    { id: 'ed_fisica', name: 'Educación Física', type: 'numeric' },
    { id: 'tecnologia', name: 'Tecnología', type: 'numeric' },
    { id: 'ingles', name: 'Idioma Extranjero Inglés', type: 'numeric' },
    { id: 'religion', name: 'Religión', type: 'concept' },
    { id: 'orientacion', name: 'Orientación', type: 'numeric' }
];

const CONCEPT_VALUES = { 'MB': 6.5, 'B': 5.5, 'S': 4.5, 'I': 3.0 };

function getConceptFromValue(val) {
    if (val >= 6.0) return 'MB';
    if (val >= 5.0) return 'B';
    if (val >= 4.0) return 'S';
    return 'I';
}

const GRADES = [
    { id: '1B', name: '1° Básico' },
    { id: '2B', name: '2° Básico' },
    { id: '3B', name: '3° Básico' },
    { id: '4B', name: '4° Básico' },
    { id: '5B', name: '5° Básico' },
    { id: '6B', name: '6° Básico' },
    { id: '7B', name: '7° Básico' },
    { id: '8B', name: '8° Básico' }
];

let state = {
    students: [],
    grades: {},
    currentSubject: 'lenguaje',
    currentGrade: '1B'
};

// Historial para deshacer cambios (Ctrl+Z / Botón Deshacer)
let historyStack = [];
const MAX_HISTORY = 25;

function pushHistorySnapshot() {
    historyStack.push(JSON.stringify(state));
    if (historyStack.length > MAX_HISTORY) {
        historyStack.shift();
    }
    updateUndoButtonUI();
}

function undoLastChange() {
    if (historyStack.length === 0) {
        showToast('No hay cambios recientes para deshacer.', 'info');
        return;
    }
    const previousJson = historyStack.pop();
    state = JSON.parse(previousJson);
    updateUndoButtonUI();
    syncState();
    buildGradeSelector();
    renderAll();
    showToast('Último cambio deshecho correctamente.', 'success');
}

function updateUndoButtonUI() {
    const btn = document.getElementById('undo-btn');
    const badge = document.getElementById('undo-count');
    if (!btn || !badge) return;
    badge.innerText = historyStack.length;
    if (historyStack.length > 0) {
        btn.disabled = false;
        btn.classList.remove('opacity-50', 'cursor-not-allowed');
    } else {
        btn.disabled = true;
        btn.classList.add('opacity-50', 'cursor-not-allowed');
    }
}
