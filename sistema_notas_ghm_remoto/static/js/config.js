const SUBJECTS = [
 { id: 'lenguaje', name: 'Lenguaje y Comunicación', type: 'numeric' },
 { id: 'matematicas', name: 'Matemática', type: 'numeric' },
 { id: 'ciencias_naturales', name: 'Ciencias Naturales', type: 'numeric' },
 { id: 'historia', name: 'Historia, Geografía y Cs. Sociales', type: 'numeric' },
 { id: 'ingles', name: 'Idioma Extranjero: Inglés', type: 'numeric' },
 { id: 'lengua_indigena', name: 'Lengua Indígena (Mapuzugun)', type: 'numeric' },
 { id: 'artes_visuales', name: 'Artes Visuales', type: 'numeric' },
 { id: 'ed_fisica', name: 'Educación Física y Salud', type: 'numeric' },
 { id: 'tecnologia', name: 'Tecnología', type: 'numeric' },
 { id: 'musica', name: 'Música', type: 'numeric' },
 { id: 'orientacion', name: 'Orientación', type: 'concept' },
 { id: 'religion', name: 'Religión', type: 'concept' }
];

const CONCEPT_VALUES = { 'MB': 6.5, 'B': 5.5, 'S': 4.5, 'I': 3.0 };

function getConceptFromValue(val) {
 if (val >= 6.0) return 'MB';
 if (val >= 5.0) return 'B';
 if (val >= 4.0) return 'S';
 return 'I';
}

const GRADES = [
 { id: '1B', name: '1° Año Básico' },
 { id: '2B', name: '2° Año Básico' },
 { id: '3B', name: '3° Año Básico' },
 { id: '4B', name: '4° Año Básico' },
 { id: '5B', name: '5° Año Básico' },
 { id: '6B', name: '6° Año Básico' },
 { id: '7B', name: '7° Año Básico' },
 { id: '8B', name: '8° Año Básico' }
];

let state = {
 students: [],
 grades: {},
 headTeachers: {},
 schoolYear: 2026,
 currentSubject: 'lenguaje',
 currentGrade: '1B',
 currentSemester: 'S1',
 currentAttendanceMonth: '2026-03'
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
