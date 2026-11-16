function addSingleStudent(event) {
    event.preventDefault();
    const nameInput = document.getElementById('student-name');
    const rutInput = document.getElementById('student-rut');

    const name = nameInput.value.trim();
    const rut = rutInput.value.trim() || 'S/R';

    if (!name) return;

    pushHistorySnapshot();

    const studentId = 'student_' + Date.now() + Math.random().toString(36).substring(2, 6);
    const classInput = document.getElementById('global-total-classes');
    const globalClasses = (classInput && parseInt(classInput.value)) || 45;

    state.students.push({
        id: studentId,
        name: name,
        rut: rut,
        grade: state.currentGrade,
        attendance: { total: globalClasses, attended: globalClasses }
    });

    state.grades[studentId] = {};
    SUBJECTS.forEach(sub => {
        state.grades[studentId][sub.id] = Array(10).fill(null);
    });

    nameInput.value = '';
    rutInput.value = '';

    syncState();
    renderAll();
    showToast('Alumno registrado y guardado.', 'success');
}

function openEditStudentModal(studentId) {
    const student = state.students.find(s => s.id === studentId);
    if (!student) return;

    document.getElementById('edit-student-id').value = student.id;
    document.getElementById('edit-student-name').value = student.name;
    document.getElementById('edit-student-rut').value = student.rut;

    const gradeSelect = document.getElementById('edit-student-grade');
    gradeSelect.innerHTML = GRADES.map(g =>
        `<option value="${g.id}" ${g.id === student.grade ? 'selected' : ''}>${g.name}</option>`
    ).join('');

    document.getElementById('edit-student-modal').classList.remove('hidden');
    document.getElementById('edit-student-modal').classList.add('flex');
}

function closeEditStudentModal() {
    document.getElementById('edit-student-modal').classList.add('hidden');
    document.getElementById('edit-student-modal').classList.remove('flex');
}

function saveEditedStudent(event) {
    event.preventDefault();
    const id = document.getElementById('edit-student-id').value;
    const newName = document.getElementById('edit-student-name').value.trim();
    const newRut = document.getElementById('edit-student-rut').value.trim() || 'S/R';
    const newGrade = document.getElementById('edit-student-grade').value;

    const student = state.students.find(s => s.id === id);
    if (!student || !newName) return;

    pushHistorySnapshot();

    student.name = newName;
    student.rut = newRut;
    student.grade = newGrade;

    closeEditStudentModal();
    syncState();
    renderAll();
    showToast('Datos del estudiante actualizados correctamente.', 'success');
}

function importFromExcelFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

            if (rows.length === 0) {
                showToast('El archivo Excel está vacío.', 'error');
                return;
            }

            pushHistorySnapshot();
            const classInput = document.getElementById('global-total-classes');
            const globalClasses = (classInput && parseInt(classInput.value)) || 45;
            let addedCount = 0;

            rows.forEach((row, index) => {
                if (!row || row.length === 0) return;
                if (index === 0 && (String(row[0]).toLowerCase().includes('nombre') || String(row[0]).toLowerCase().includes('alumno'))) {
                    return;
                }

                const name = row[0] ? String(row[0]).trim() : '';
                const rut = row[1] ? String(row[1]).trim() : 'S/R';

                if (name) {
                    const studentId = 'student_xls_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
                    state.students.push({
                        id: studentId,
                        name: name,
                        rut: rut,
                        grade: state.currentGrade,
                        attendance: { total: globalClasses, attended: globalClasses }
                    });

                    state.grades[studentId] = {};
                    SUBJECTS.forEach(sub => {
                        state.grades[studentId][sub.id] = Array(10).fill(null);
                    });
                    addedCount++;
                }
            });

            document.getElementById('excel-file-input').value = '';

            if (addedCount > 0) {
                syncState();
                renderAll();
                showToast(`Se cargaron con éxito ${addedCount} alumnos desde Excel.`, 'success');
            } else {
                historyStack.pop();
                updateUndoButtonUI();
                showToast('No se encontraron registros en el archivo.', 'error');
            }
        } catch (error) {
            console.error(error);
            showToast('Ocurrió un error al procesar el archivo Excel.', 'error');
        }
    };
    reader.readAsArrayBuffer(file);
}

function addBulkStudents() {
    const bulkText = document.getElementById('bulk-names').value;
    const lines = bulkText.split(/\r?\n/);
    let addedCount = 0;
    const classInput = document.getElementById('global-total-classes');
    const globalClasses = (classInput && parseInt(classInput.value)) || 45;
    const rutRegex = /^(\d{1,2}(\.?\d{3}){2}-?[\dkK])|(\d{7,8}-?[\dkK])$/;

    pushHistorySnapshot();

    lines.forEach(line => {
        const trimmedLine = line.trim();
        if (!trimmedLine) return;

        let name = trimmedLine;
        let rut = 'S/R';
        let parts = [];

        if (trimmedLine.includes('\t')) {
            parts = trimmedLine.split('\t');
        } else if (trimmedLine.includes(';')) {
            parts = trimmedLine.split(';');
        } else if (trimmedLine.includes(',')) {
            const tempParts = trimmedLine.split(',');
            const lastPart = tempParts[tempParts.length - 1].trim();
            if (rutRegex.test(lastPart) || lastPart.includes('-') || (lastPart.length >= 7 && lastPart.length <= 10)) {
                rut = lastPart;
                tempParts.pop();
                name = tempParts.join(',').trim();
            } else {
                parts = tempParts;
            }
        } else {
            parts = trimmedLine.split(/\s{2,}/);
        }

        if (parts.length >= 2) {
            const part0 = parts[0].trim();
            const part1 = parts[1].trim();
            if (rutRegex.test(part1) || part1.includes('-') || !isNaN(part1[0])) {
                name = part0;
                rut = part1;
            } else if (rutRegex.test(part0) || part0.includes('-') || !isNaN(part0[0])) {
                name = part1;
                rut = part0;
            } else {
                name = part0;
                rut = part1;
            }
        } else if (rut === 'S/R') {
            const words = trimmedLine.split(/\s+/);
            if (words.length > 1) {
                const lastWord = words[words.length - 1];
                if (rutRegex.test(lastWord) || lastWord.includes('-') || !isNaN(lastWord[0])) {
                    rut = lastWord;
                    words.pop();
                    name = words.join(' ');
                }
            }
        }

        name = name.trim();
        rut = rut.trim();

        if (name) {
            const studentId = 'student_' + Date.now() + Math.random().toString(36).substring(2, 6);
            state.students.push({
                id: studentId,
                name: name,
                rut: rut,
                grade: state.currentGrade,
                attendance: { total: globalClasses, attended: globalClasses }
            });

            state.grades[studentId] = {};
            SUBJECTS.forEach(sub => {
                state.grades[studentId][sub.id] = Array(10).fill(null);
            });
            addedCount++;
        }
    });

    document.getElementById('bulk-names').value = '';

    if (addedCount > 0) {
        syncState();
        renderAll();
        showToast(`Se cargaron con éxito ${addedCount} alumnos.`, 'success');
    } else {
        historyStack.pop();
        updateUndoButtonUI();
        showToast('No se encontraron registros válidos para ingresar.', 'error');
    }
}

function removeStudent(studentId) {
    pushHistorySnapshot();
    state.students = state.students.filter(s => s.id !== studentId);
    delete state.grades[studentId];
    syncState();
    renderAll();
    showToast('Estudiante eliminado (puedes usar "Deshacer" si fue un error).', 'info');
}

function removeStudentsFromCurrentGrade() {
    const currentObj = GRADES.find(g => g.id === state.currentGrade);
    if (confirm(`¿Está seguro de eliminar a todos los alumnos del curso "${currentObj.name}"?`)) {
        pushHistorySnapshot();
        state.students.forEach(s => {
            if (s.grade === state.currentGrade) {
                delete state.grades[s.id];
            }
        });
        state.students = state.students.filter(s => s.grade !== state.currentGrade);
        syncState();
        renderAll();
        showToast(`Se ha vaciado la lista del curso ${currentObj.name}.`, 'info');
    }
}

function renderStudentsList() {
    const container = document.getElementById('students-list-body');
    if (!container) return;
    const filtered = getFilteredStudents();

    if (filtered.length === 0) {
        container.innerHTML = `
            <tr>
                <td colspan="4" class="px-4 py-8 text-center text-gray-400">No hay alumnos registrados en este curso.</td>
            </tr>
        `;
        return;
    }

    container.innerHTML = filtered.map((student, index) => `
        <tr class="hover:bg-gray-50 transition">
            <td class="px-4 py-3 text-center font-bold text-gray-400">${index + 1}</td>
            <td class="px-4 py-3 font-semibold text-gray-800">${escapeHtml(student.name)}</td>
            <td class="px-4 py-3 text-gray-600 font-mono">${escapeHtml(student.rut)}</td>
            <td class="px-4 py-3 text-center flex items-center justify-center gap-1">
                <button onclick="openEditStudentModal('${student.id}')" class="text-blue-600 hover:text-blue-900 transition p-1.5 hover:bg-blue-50 rounded" title="Modificar Nombre, RUT o Curso">
                    <i data-lucide="pencil" class="w-4 h-4"></i>
                </button>
                <button onclick="removeStudent('${student.id}')" class="text-red-600 hover:text-red-900 transition p-1.5 hover:bg-red-50 rounded" title="Eliminar Alumno">
                    <i data-lucide="user-minus" class="w-4 h-4"></i>
                </button>
            </td>
        </tr>
    `).join('');
}
