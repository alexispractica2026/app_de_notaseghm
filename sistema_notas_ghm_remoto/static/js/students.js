function getFilteredStudents() {
    const grade = state.currentGrade || '1B';
    return (state.students || [])
        .filter(s => (s.grade || '1B') === grade)
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

function addSingleStudent(event) {
    if (event) event.preventDefault();

    const nameInput = document.getElementById('student-name');
    const rutInput = document.getElementById('student-rut');
    if (!nameInput) return;

    const name = nameInput.value.trim();
    const rut = rutInput ? rutInput.value.trim() : '';

    if (!name) {
        showToast('Ingresa el nombre del estudiante.', 'error');
        return;
    }

    pushHistorySnapshot();

    if (!Array.isArray(state.students)) state.students = [];
    if (!state.grades || typeof state.grades !== 'object') state.grades = {};

    const newStudent = {
        id: `stu_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        name,
        rut,
        grade: state.currentGrade || '1B',
        attendanceCalendar: {},
        attendanceObs: { S1: '', S2: '' }
    };

    state.students.push(newStudent);
    state.grades[newStudent.id] = { S1: {}, S2: {} };
    saveActiveYearToBucket();

    nameInput.value = '';
    if (rutInput) rutInput.value = '';

    renderAll();
    syncState();
    showToast('Estudiante registrado correctamente.', 'success');
}

function addBulkStudents() {
    const textarea = document.getElementById('bulk-names');
    if (!textarea) return;
    const lines = textarea.value.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return;

    pushHistorySnapshot();
    if (!Array.isArray(state.students)) state.students = [];
    if (!state.grades || typeof state.grades !== 'object') state.grades = {};

    let count = 0;

    lines.forEach((line, idx) => {
        let name = line;
        let rut = '';

        if (line.includes('\t')) {
            const parts = line.split('\t').map(p => p.trim());
            name = parts[0] || '';
            rut = parts[1] || '';
        } else {
            const rutMatch = line.match(/(\d{1,2}\.?\d{3}\.?\d{3}-[\dkK])$/);
            if (rutMatch) {
                rut = rutMatch[1];
                name = line.replace(rut, '').trim();
            }
        }

        if (name) {
            const newStudent = {
                id: `stu_${Date.now()}_${idx}_${Math.floor(Math.random() * 1000)}`,
                name,
                rut,
                grade: state.currentGrade || '1B',
                attendanceCalendar: {},
                attendanceObs: { S1: '', S2: '' }
            };
            state.students.push(newStudent);
            state.grades[newStudent.id] = { S1: {}, S2: {} };
            count++;
        }
    });

    saveActiveYearToBucket();
    textarea.value = '';
    renderAll();
    syncState();
    showToast(`${count} estudiantes cargados en el curso.`, 'success');
}

function importFromExcelFile(event) {
    const file = event.target.files?.[0];
    if (!file || typeof XLSX === 'undefined') return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

            pushHistorySnapshot();
            if (!Array.isArray(state.students)) state.students = [];
            if (!state.grades || typeof state.grades !== 'object') state.grades = {};

            let count = 0;

            rows.forEach((row, idx) => {
                if (!row || !row[0]) return;
                const name = String(row[0]).trim();
                const rut = row[1] ? String(row[1]).trim() : '';

                if (idx === 0 && name.toLowerCase().includes('nombre')) return;

                const newStudent = {
                    id: `stu_${Date.now()}_${idx}_${Math.floor(Math.random() * 1000)}`,
                    name,
                    rut,
                    grade: state.currentGrade || '1B',
                    attendanceCalendar: {},
                    attendanceObs: { S1: '', S2: '' }
                };
                state.students.push(newStudent);
                state.grades[newStudent.id] = { S1: {}, S2: {} };
                count++;
            });

            saveActiveYearToBucket();
            renderAll();
            syncState();
            showToast(`${count} estudiantes importados desde Excel.`, 'success');
        } catch (err) {
            showToast('No se pudo leer el archivo Excel.', 'error');
        }
    };
    reader.readAsArrayBuffer(file);
    event.target.value = '';
}

function renderStudentsList() {
    const tbody = document.getElementById('students-list-body');
    const badge = document.getElementById('student-count-badge');
    if (!tbody) return;

    const filtered = getFilteredStudents();
    if (badge) badge.textContent = filtered.length;

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="p-8 text-center text-gray-400">No hay estudiantes registrados en este curso aún.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map((st, idx) => `
        <tr class="hover:bg-blue-50/40 transition">
            <td class="px-4 py-2.5 text-center font-bold text-gray-400 text-xs">${idx + 1}</td>
            <td class="px-4 py-2.5 font-semibold text-gray-900">${escapeHtml(st.name)}</td>
            <td class="px-4 py-2.5 text-gray-600 font-mono text-xs">${escapeHtml(st.rut || '-')}</td>
            <td class="px-4 py-2.5 text-center">
                <div class="inline-flex items-center gap-1.5">
                    <button type="button" onclick="openEditStudentModal('${st.id}')" class="p-1.5 text-blue-600 hover:bg-blue-100 rounded-lg transition" title="Editar estudiante">
                        <i data-lucide="pencil" class="w-4 h-4"></i>
                    </button>
                    <button type="button" onclick="deleteStudent('${st.id}')" class="p-1.5 text-red-600 hover:bg-red-100 rounded-lg transition" title="Eliminar estudiante">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

function openEditStudentModal(studentId) {
    const st = state.students.find(s => s.id === studentId);
    if (!st) return;

    document.getElementById('edit-student-id').value = st.id;
    document.getElementById('edit-student-name').value = st.name;
    document.getElementById('edit-student-rut').value = st.rut || '';
    document.getElementById('edit-student-grade').value = st.grade || state.currentGrade || '1B';

    const modal = document.getElementById('edit-student-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeEditStudentModal() {
    const modal = document.getElementById('edit-student-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function saveEditedStudent(event) {
    if (event) event.preventDefault();
    const id = document.getElementById('edit-student-id').value;
    const name = document.getElementById('edit-student-name').value.trim();
    const rut = document.getElementById('edit-student-rut').value.trim();
    const grade = document.getElementById('edit-student-grade').value;

    const st = state.students.find(s => s.id === id);
    if (!st || !name) return;

    pushHistorySnapshot();
    st.name = name;
    st.rut = rut;
    st.grade = grade;
    saveActiveYearToBucket();

    closeEditStudentModal();
    renderAll();
    syncState();
    showToast('Datos del estudiante actualizados.', 'success');
}

function deleteStudent(studentId) {
    if (!confirm('¿Eliminar a este estudiante y todas sus calificaciones?')) return;
    pushHistorySnapshot();
    state.students = state.students.filter(s => s.id !== studentId);
    delete state.grades[studentId];
    saveActiveYearToBucket();
    renderAll();
    syncState();
    showToast('Estudiante eliminado.', 'info');
}

function removeStudentsFromCurrentGrade() {
    const grade = state.currentGrade || '1B';
    const filtered = getFilteredStudents();
    if (filtered.length === 0) return;
    if (!confirm(`¿Vaciar toda la lista de estudiantes de ${GRADE_LABELS[grade]}?`)) return;

    pushHistorySnapshot();
    const idsToRemove = new Set(filtered.map(s => s.id));
    state.students = state.students.filter(s => !idsToRemove.has(s.id));
    idsToRemove.forEach(id => delete state.grades[id]);
    saveActiveYearToBucket();

    renderAll();
    syncState();
    showToast('Lista del curso vaciada.', 'info');
}
