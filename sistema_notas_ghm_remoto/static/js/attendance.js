function updateGlobalClasses(val) {
    let total = parseInt(val) || 45;
    if (total < 1) total = 1;

    pushHistorySnapshot();

    getFilteredStudents().forEach(student => {
        student.attendance.total = total;
        if (student.attendance.attended > total) {
            student.attendance.attended = total;
        }
    });

    syncState();
    renderAttendanceTable();
    showToast(`Días lectivos planificados para el curso: ${total} días.`, 'success');
}

function setAttendanceToAll(percentage) {
    const filtered = getFilteredStudents();
    if (filtered.length === 0) {
        showToast('No hay alumnos registrados en este curso.', 'error');
        return;
    }

    pushHistorySnapshot();
    
    filtered.forEach(student => {
        const total = student.attendance.total || 45;
        student.attendance.attended = Math.round(total * percentage);
    });

    syncState();
    renderAttendanceTable();
    showToast(`Asistencia del curso establecida al ${percentage * 100}%.`, 'success');
}

function updateStudentAttendance(studentId, attendedVal) {
    const student = state.students.find(s => s.id === studentId);
    if (!student) return;

    let attended = parseInt(attendedVal);
    if (isNaN(attended) || attended < 0) attended = 0;
    if (attended > student.attendance.total) {
        attended = student.attendance.total;
        showToast(`Ajustado al límite escolar: ${student.attendance.total}.`, 'info');
    }

    if (student.attendance.attended === attended) return;

    pushHistorySnapshot();
    student.attendance.attended = attended;
    syncState();

    const pct = Math.round((attended / student.attendance.total) * 100);
    const pctCell = document.getElementById(`pct-${studentId}`);
    const condCell = document.getElementById(`cond-${studentId}`);
    const inputField = document.getElementById(`att-input-${studentId}`);

    if (inputField) inputField.value = attended;

    if (pctCell && condCell) {
        pctCell.innerText = `${pct}%`;
        if (pct < 85) {
            pctCell.className = "px-4 py-3 text-center font-bold text-red-600";
            condCell.innerHTML = `<span class="bg-red-100 text-red-800 text-xs px-2.5 py-1 rounded-full font-bold flex items-center justify-center gap-1 w-fit mx-auto"><i data-lucide="x" class="w-3.5 h-3.5"></i> Reprobado</span>`;
        } else {
            pctCell.className = "px-4 py-3 text-center font-bold text-emerald-600";
            condCell.innerHTML = `<span class="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-1 rounded-full font-bold flex items-center justify-center gap-1 w-fit mx-auto"><i data-lucide="check" class="w-3.5 h-3.5"></i> Aprobado</span>`;
        }
        lucide.createIcons();
    }
}

function renderAttendanceTable() {
    const container = document.getElementById('attendance-list-body');
    const filtered = getFilteredStudents();

    if (filtered.length === 0) {
        container.innerHTML = `
            <tr>
                <td colspan="6" class="px-4 py-8 text-center text-gray-400">No hay alumnos registrados en este curso.</td>
            </tr>
        `;
        return;
    }

    const firstStudent = filtered[0];
    if (firstStudent && firstStudent.attendance) {
        const classInput = document.getElementById('global-total-classes');
        if (classInput) classInput.value = firstStudent.attendance.total;
    }

    container.innerHTML = filtered.map((student, idx) => {
        const total = student.attendance.total || 45;
        const attended = student.attendance.attended !== undefined ? student.attendance.attended : total;
        const pct = Math.round((attended / total) * 100);
        const isReprobate = pct < 85;

        return `
            <tr class="hover:bg-gray-50 transition">
                <td class="px-4 py-3 text-center font-bold text-gray-400">${idx + 1}</td>
                <td class="px-4 py-3 font-semibold text-gray-800">${escapeHtml(student.name)}</td>
                <td class="px-4 py-3 text-center font-semibold text-gray-500">${total}</td>
                <td class="px-4 py-3 text-center">
                    <input 
                        type="number" 
                        min="0" 
                        max="${total}" 
                        value="${attended}" 
                        onchange="updateStudentAttendance('${student.id}', this.value)"
                        id="att-input-${student.id}"
                        class="w-20 px-2 py-1 text-center border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm font-semibold"
                    >
                </td>
                <td class="px-4 py-3 text-center font-bold ${isReprobate ? 'text-red-600' : 'text-emerald-600'}" id="pct-${student.id}">
                    ${pct}%
                </td>
                <td class="px-4 py-3 text-center" id="cond-${student.id}">
                    ${isReprobate ? 
                        `<span class="bg-red-100 text-red-800 text-xs px-2.5 py-1 rounded-full font-bold flex items-center justify-center gap-1 w-fit mx-auto"><i data-lucide="x" class="w-3.5 h-3.5"></i> Reprobado</span>` : 
                        `<span class="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-1 rounded-full font-bold flex items-center justify-center gap-1 w-fit mx-auto"><i data-lucide="check" class="w-3.5 h-3.5"></i> Aprobado</span>`
                    }
                </td>
            </tr>
        `;
    }).join('');
    lucide.createIcons();
}
