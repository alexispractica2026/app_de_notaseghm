function getSchoolLogoUrl() {
 const headerImg = document.querySelector('header img');
 if (headerImg && headerImg.src && !headerImg.src.includes('unsplash.com')) {
 return headerImg.src;
 }
 return window.location.origin + '/static/img/garcia.jpg';
}

function getTeacherFullName() {
 const inputVal = document.getElementById('global-head-teacher')?.value?.trim();
 if (inputVal) return inputVal;
 const savedVal = state.headTeachers?.[state.currentGrade];
 if (savedVal) return savedVal;
 const badge = document.getElementById('header-teacher-badge');
 if (badge && badge.innerText.trim()) return badge.innerText.trim();
 return 'Profesor(a) Jefe';
}

function triggerPrintAfterImagesLoad() {
 const printArea = document.getElementById('print-area');
 const images = Array.from(printArea.querySelectorAll('img'));
 if (images.length === 0) {
 window.print();
 return;
 }

 let loaded = 0;
 const done = () => {
 loaded++;
 if (loaded >= images.length) {
 setTimeout(() => window.print(), 100);
 }
 };

 images.forEach(img => {
 if (img.complete && img.naturalWidth > 0) {
 done();
 } else {
 img.onload = done;
 img.onerror = done;
 }
 });
}

function updateStudentDropdowns() {
 const selector = document.getElementById('student-report-selector');
 if (!selector) return;
 const filtered = getFilteredStudents();

 if (filtered.length === 0) {
 selector.innerHTML = `<option value="">-- No hay alumnos en este curso --</option>`;
 return;
 }

 const prevVal = selector.value;
 selector.innerHTML = filtered.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
 if (prevVal && filtered.some(s => s.id === prevVal)) {
 selector.value = prevVal;
 }
}

function getCourseOfficialLabel(gradeId) {
 const map = {
 '1B': '1° AÑO BÁSICO',
 '2B': '2° AÑO BÁSICO',
 '3B': '3° AÑO BÁSICO',
 '4B': '4° AÑO BÁSICO',
 '5B': '5° AÑO BÁSICO',
 '6B': '6° AÑO BÁSICO',
 '7B': '7° AÑO BÁSICO',
 '8B': '8° AÑO BÁSICO'
 };
 return map[gradeId] || 'EDUCACIÓN BÁSICA';
}

function getCombinedSubjectAverage(studentId, subjectId, period) {
 if (period === 'ANUAL') {
 const subj = SUBJECTS.find(s => s.id === subjectId);
 const avg1 = getStudentSubjectAverage(studentId, subjectId, 'S1');
 const avg2 = getStudentSubjectAverage(studentId, subjectId, 'S2');
 if (avg1 === null && avg2 === null) return null;
 if (avg1 !== null && avg2 === null) return avg1;
 if (avg1 === null && avg2 !== null) return avg2;

 if (subj && subj.type === 'concept') {
 const v1 = CONCEPT_VALUES[avg1] || 4.0;
 const v2 = CONCEPT_VALUES[avg2] || 4.0;
 return getConceptFromValue((v1 + v2) / 2);
 }
 return Math.round(((Number(avg1) + Number(avg2)) / 2) * 10) / 10;
 }
 return getStudentSubjectAverage(studentId, subjectId, period);
}

function buildStudentReportHTML(student) {
 const courseObj = GRADES.find(g => g.id === student.grade);
 const courseName = courseObj ? courseObj.name : 'Educación Básica';
 const courseUpper = getCourseOfficialLabel(student.grade);
 const period = state.currentSemester || 'S1';
 const year = state.schoolYear || 2026;

 const periodoLabel = period === 'ANUAL'
 ? `Calificación Anual ${year}`
 : (period === 'S2' ? `2° Semestre ${year}` : `1° Semestre ${year}`);

 const certTitle = period === 'ANUAL'
 ? `CERTIFICADO ANUAL DE CALIFICACIONES ${year}`
 : `CERTIFICADO DE CALIFICACIONES ${year}`;

 const teacherName = getTeacherFullName();

 let totalGeneral = 0;
 let numericSubjectsCount = 0;
 let reprobatedCount = 0;

 const subjectsRows = SUBJECTS.map(subj => {
 const avgVal = getCombinedSubjectAverage(student.id, subj.id, period);
 const isConcept = subj.type === 'concept';

 let avgStr = '-';
 let isDeficient = false;

 if (avgVal !== null) {
 avgStr = isConcept ? avgVal : Number(avgVal).toFixed(1);
 if (isConcept) {
 if (avgVal === 'I') { isDeficient = true; reprobatedCount++; }
 } else {
 totalGeneral += Number(avgVal);
 numericSubjectsCount++;
 if (Number(avgVal) < 4.0) { isDeficient = true; reprobatedCount++; }
 }
 }

 let notasCellHtml = `<span class="italic text-gray-500">Sin Notas</span>`;

 if (period === 'ANUAL') {
 const s1Grades = (state.grades[student.id]?.S1?.[subj.id] || []).filter(g => g !== null);
 const s2Grades = (state.grades[student.id]?.S2?.[subj.id] || []).filter(g => g !== null);
 const allGrades = [...s1Grades, ...s2Grades];
 if (allGrades.length > 0) {
 notasCellHtml = allGrades.map(g => {
 const renderVal = isConcept ? g : Number(g).toFixed(1);
 const deficient = isConcept ? (g === 'I') : (g < 4.0);
 return `<span class="font-semibold ${deficient ? 'text-red-600' : 'text-blue-700'}">${renderVal}</span>`;
 }).join(' &nbsp;');
 }
 } else {
 const subGrades = state.grades[student.id]?.[period]?.[subj.id] || Array(10).fill(null);
 const validNotas = subGrades.filter(g => g !== null);
 if (validNotas.length > 0) {
 notasCellHtml = validNotas.map(g => {
 const renderVal = isConcept ? g : Number(g).toFixed(1);
 const deficient = isConcept ? (g === 'I') : (g < 4.0);
 return `<span class="font-semibold ${deficient ? 'text-red-600' : 'text-blue-700'}">${renderVal}</span>`;
 }).join(' &nbsp;');
 }
 }

 return `
 <tr class="border-b border-gray-400">
 <td class="border-r border-gray-400 px-3 py-1.5 font-bold text-gray-900 text-[11px]">${subj.name}</td>
 <td class="border-r border-gray-400 px-3 py-1.5 text-center text-[11px]">${notasCellHtml}</td>
 <td class="px-3 py-1.5 text-center font-extrabold text-[11px] ${avgVal === null ? 'text-gray-500' : (isDeficient ? 'text-red-600' : 'text-blue-800')}">${avgStr}</td>
 </tr>
 `;
 }).join('');

 const generalAvg = numericSubjectsCount > 0 ? (totalGeneral / numericSubjectsCount) : 0;
 const generalAvgFormated = generalAvg > 0 ? (Math.round(generalAvg * 10) / 10).toFixed(1) : '-';

 const attSemParam = period === 'ANUAL' ? null : period;
 const attStats = typeof getStudentAttendanceStats === 'function'
 ? getStudentAttendanceStats(student, attSemParam)
 : { total: 45, attended: 45, justified: 0, pct: 100 };

 const totalLectivos = attStats.total;
 const asistPct = attStats.pct;
 const obsAsistencia = period === 'ANUAL'
 ? [student.attendanceObs?.S1, student.attendanceObs?.S2].filter(Boolean).join(' | ')
 : (student.attendanceObs?.[period] || '');

 let situation = "APROBADO(A)";
 let situationColor = "text-emerald-700";

 if (asistPct < 85 && totalLectivos > 0) {
 situation = "REPROBADO(A) POR ASISTENCIA";
 situationColor = "text-red-600";
 } else if (generalAvg < 4.0 && generalAvg > 0) {
 situation = "REPROBADO(A) POR RENDIMIENTO";
 situationColor = "text-red-600";
 } else if (reprobatedCount >= 3) {
 situation = "REPROBADO(A)";
 situationColor = "text-red-600";
 } else if (numericSubjectsCount === 0) {
 situation = "PENDIENTE";
 situationColor = "text-amber-600";
 }

 return `
 <div class="p-4 bg-white select-none text-black font-sans">
 <!-- ENCABEZADO MINISTERIAL -->
 <div class="flex items-center justify-between pb-3 border-b-2 border-blue-900 mb-4">
 <div class="flex items-center gap-3">
 <img src="${getSchoolLogoUrl()}" class="w-14 h-16 object-contain">
 <div>
 <h1 class="text-sm font-extrabold text-blue-900 uppercase tracking-tight">ESCUELA GARCÍA HURTADO DE MENDOZA</h1>
 <p class="text-[10px] text-gray-500 font-medium">Osorno, Región de Los Lagos, Chile | RBD: 7337-7</p>
 </div>
 </div>
 <div class="text-right">
 <p class="text-[10px] font-extrabold text-gray-900 uppercase">MINISTERIO DE EDUCACIÓN</p>
 <p class="text-[10px] font-semibold text-gray-700">República de Chile</p>
 </div>
 </div>

 <!-- TÍTULO CENTRAL -->
 <h2 class="text-center text-base font-extrabold uppercase tracking-wide text-gray-900 mb-3">${certTitle}</h2>

 <!-- RECUADRO LEGAL OFICIAL -->
 <div class="border border-gray-400 bg-gray-50/70 px-3.5 py-2.5 text-[9.5px] leading-relaxed text-justify text-gray-800 mb-4">
 RECONOCIDO OFICIALMENTE POR EL MINISTERIO DE EDUCACIÓN DE LA REPÚBLICA DE CHILE SEGÚN Res.Rec. Oficial/doc Traspaso
 N° 9965 del año 1981 ROL BASE DE DATOS N° 7337 - 7 OTORGA EL PRESENTE CERTIFICADO DE CALIFICACIONES ANUALES Y
 SITUACION FINAL A DON(A) <strong class="uppercase font-extrabold text-black">${escapeHtml(student.name)}</strong> RUN: <strong class="font-extrabold text-black">${escapeHtml(student.rut)}</strong> DEL CURSO <strong class="font-extrabold text-black">${courseUpper}</strong> DE ENSEÑANZA
 BÁSICA DE ACUERDO AL PLAN Y PROGRAMAS DE ESTUDIOS APROBADOS POR DECRETO O RESOL. EXENTA N° 2960 DEL AÑO 2012
 Y REGLAMENTO DE EVALUACION Y PROMOCION DTO.EXENTO N°67 DE 2018.
 </div>

 <!-- DATOS DEL ESTUDIANTE (2 COLUMNAS) -->
 <div class="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[10.5px] mb-4">
 <div class="border-b border-dashed border-gray-300 pb-1">
 <span class="font-bold text-gray-900">Estudiante:</span> <span class="uppercase text-gray-800">${escapeHtml(student.name)}</span>
 </div>
 <div class="border-b border-dashed border-gray-300 pb-1">
 <span class="font-bold text-gray-900">RUN:</span> <span class="text-gray-800">${escapeHtml(student.rut)}</span>
 </div>
 <div class="border-b border-dashed border-gray-300 pb-1">
 <span class="font-bold text-gray-900">Curso:</span> <span class="text-gray-800">${courseName}</span>
 </div>
 <div class="border-b border-dashed border-gray-300 pb-1">
 <span class="font-bold text-gray-900">Período Académico:</span> <span class="text-gray-800">${periodoLabel}</span>
 </div>
 <div class="border-b border-dashed border-gray-300 pb-1">
 <span class="font-bold text-gray-900">Profesor(a) Jefe:</span> <span class="text-gray-800">${escapeHtml(teacherName)}</span>
 </div>
 <div class="border-b border-dashed border-gray-300 pb-1">
 <span class="font-bold text-gray-900">Establecimiento:</span> <span class="text-gray-800">Escuela García Hurtado de Mendoza</span>
 </div>
 </div>

 <!-- TABLA CALIFICACIONES DE PLAN DE ESTUDIOS -->
 <p class="text-[11px] font-bold text-gray-900 mb-1.5">Calificaciones de Plan de Estudios</p>
 <table class="w-full border-collapse border border-gray-800 text-[11px] mb-3">
 <thead>
 <tr class="bg-gray-100 border-b border-gray-800 text-gray-900">
 <th class="border-r border-gray-400 px-3 py-2 text-left font-bold w-56">Asignatura</th>
 <th class="border-r border-gray-400 px-3 py-2 text-center font-bold">Calificaciones Parciales</th>
 <th class="px-3 py-2 text-center font-bold w-24 leading-tight">Promedio<br>Período</th>
 </tr>
 </thead>
 <tbody>
 ${subjectsRows}
 </tbody>
 </table>

 <!-- RECUADROS INFERIORES DE PROMEDIO Y ASISTENCIA -->
 <div class="grid grid-cols-2 gap-3 mb-1.5">
 <div class="border border-gray-800 px-3 py-2 text-[11px] font-extrabold uppercase tracking-tight">
 PROMEDIO GENERAL PLANILLA (*): <span class="${parseFloat(generalAvgFormated) < 4.0 ? 'text-red-600' : 'text-blue-700'} text-xs ml-1">${generalAvgFormated}</span>
 </div>
 <div class="border border-gray-800 px-3 py-2 text-[11px] font-extrabold uppercase tracking-tight">
 ASISTENCIA ACUMULADA: <span class="${asistPct < 85 && totalLectivos > 0 ? 'text-red-600' : 'text-emerald-700'} text-xs ml-1">${asistPct}%</span>
 </div>
 </div>

 <!-- NOTA DECRETO 67 -->
 <p class="text-[8.5px] italic text-gray-600 mb-2.5">
 (*) Según Reglamento Decreto Exento N° 67 de 2018, las calificaciones cualitativas (conceptos en Orientación y Religión) no influyen en el promedio general del estudiante.
 </p>

 <!-- SITUACIÓN FINAL ACADÉMICA -->
 <div class="border border-gray-800 px-3 py-2 text-[11px] font-extrabold uppercase tracking-tight mb-4">
 SITUACIÓN FINAL ACADÉMICA: <span class="${situationColor} ml-1">${situation}</span>
 </div>

 ${obsAsistencia ? `
 <div class="border border-gray-300 px-3 py-1.5 text-[9.5px] text-gray-700 mb-4 bg-gray-50">
 <strong>Observaciones / Justificativos:</strong> ${escapeHtml(obsAsistencia)}
 </div>` : ''}

 <!-- FIRMAS -->
 <div class="grid grid-cols-2 gap-8 text-center text-[9.5px] font-bold text-gray-700 mt-10">
 <div>
 <div class="w-40 mx-auto border-t border-gray-600 pt-1"></div>
 <p>${escapeHtml(teacherName)}</p>
 <p class="text-[8.5px] font-normal text-gray-500">Profesor(a) Jefe</p>
 </div>
 <div>
 <div class="w-40 mx-auto border-t border-gray-600 pt-1"></div>
 <p>Dirección / Unidad Técnica</p>
 <p class="text-[8.5px] font-normal text-gray-500">Escuela García Hurtado de Mendoza</p>
 </div>
 </div>
 </div>
 `;
}

function generateReport() {
 const reportDiv = document.getElementById('report-view');
 if (!reportDiv) return;
 const studentId = document.getElementById('student-report-selector')?.value;
 const filtered = getFilteredStudents();

 if (!studentId || filtered.length === 0) {
 reportDiv.innerHTML = `
 <div class="py-12 text-center text-gray-400 font-medium">
 <i data-lucide="user" class="w-12 h-12 mx-auto mb-2 text-gray-300"></i>
 <p>Selecciona un alumno para emitir su certificado oficial de notas.</p>
 </div>
 `;
 return;
 }

 const student = state.students.find(s => s.id === studentId);
 if (!student) return;

 reportDiv.innerHTML = buildStudentReportHTML(student);
 if (typeof lucide !== 'undefined') lucide.createIcons();
}

function printReport() {
 const studentId = document.getElementById('student-report-selector')?.value;
 if (!studentId) {
 showToast('Selecciona un estudiante primero.', 'error');
 return;
 }
 const student = state.students.find(s => s.id === studentId);
 if (!student) return;

 document.getElementById('print-area').innerHTML = buildStudentReportHTML(student);
 triggerPrintAfterImagesLoad();
}

function printAllStudentReports() {
 const filtered = getFilteredStudents();
 if (filtered.length === 0) {
 showToast('No hay alumnos registrados en este curso.', 'error');
 return;
 }

 document.getElementById('print-area').innerHTML = filtered.map(student => `
 <div class="page-break mb-8">${buildStudentReportHTML(student)}</div>
 `).join('');
 triggerPrintAfterImagesLoad();
}

function printCourseActa() {
 const filtered = getFilteredStudents();
 if (filtered.length === 0) {
 showToast('No hay estudiantes en este curso para generar un acta.', 'error');
 return;
 }

 const courseObj = GRADES.find(g => g.id === state.currentGrade);
 const courseName = courseObj ? courseObj.name : 'Educación Básica';
 const period = state.currentSemester || 'S1';
 const year = state.schoolYear || 2026;
 const semLabel = period === 'ANUAL' ? `Calificación Anual ${year}` : (period === 'S2' ? `2° Semestre ${year}` : `1° Semestre ${year}`);

 const subHeadersHtml = SUBJECTS.map(subj => `
 <th class="border border-gray-400 text-center px-1 py-1 text-[8px] font-bold w-12 bg-gray-100 truncate" title="${subj.name}">${subj.name}</th>
 `).join('');

 const rowsHtml = filtered.map((student, idx) => {
 let totalGeneral = 0;
 let numericSubjectsCount = 0;
 let reprobatedCount = 0;

 const cellsHtml = SUBJECTS.map(subj => {
 const avgVal = getCombinedSubjectAverage(student.id, subj.id, period);
 const isConcept = subj.type === 'concept';

 if (avgVal !== null) {
 if (isConcept) {
 if (avgVal === 'I') reprobatedCount++;
 return `<td class="border border-gray-400 text-center font-bold text-[9px] py-1.5 ${avgVal === 'I' ? 'text-red-600 bg-red-50' : 'text-blue-800'}">${avgVal}</td>`;
 } else {
 totalGeneral += Number(avgVal);
 numericSubjectsCount++;
 if (Number(avgVal) < 4.0) reprobatedCount++;
 return `<td class="border border-gray-400 text-center font-bold text-[9px] py-1.5 ${Number(avgVal) < 4.0 ? 'text-red-600 bg-red-50' : 'text-blue-800'}">${Number(avgVal).toFixed(1)}</td>`;
 }
 }
 return `<td class="border border-gray-400 text-center text-gray-400 py-1.5 font-medium">-</td>`;
 }).join('');

 const generalAvg = numericSubjectsCount > 0 ? (totalGeneral / numericSubjectsCount) : 0;
 const generalAvgFormated = generalAvg > 0 ? (Math.round(generalAvg * 10) / 10).toFixed(1) : '-';

 const attStats = typeof getStudentAttendanceStats === 'function'
 ? getStudentAttendanceStats(student, period === 'ANUAL' ? null : period)
 : { total: 45, pct: 100 };
 const asistPct = attStats.pct;

 let situation = "APROBADO";
 let situationColor = "text-emerald-700 font-bold";
 if ((asistPct < 85 && attStats.total > 0) || (generalAvg < 4.0 && generalAvg > 0) || reprobatedCount >= 3) {
 situation = "REPROBADO";
 situationColor = "text-red-600 font-black";
 } else if (numericSubjectsCount === 0) {
 situation = "PENDIENTE";
 situationColor = "text-yellow-600 font-bold";
 }

 return `
 <tr class="border-b border-gray-400">
 <td class="border border-gray-400 text-center px-1 font-bold text-gray-500 text-[8px]">${idx + 1}</td>
 <td class="border border-gray-400 px-2 py-1.5 text-[9px] font-bold text-gray-900 truncate max-w-[130px]" title="${escapeHtml(student.name)}">${escapeHtml(student.name)}</td>
 <td class="border border-gray-400 px-1 py-1.5 text-[8px] text-gray-500 text-center font-mono">${escapeHtml(student.rut)}</td>
 ${cellsHtml}
 <td class="border border-gray-400 text-center font-black text-[10px] bg-blue-50 text-blue-900">${generalAvgFormated}</td>
 <td class="border border-gray-400 text-center font-bold text-[9px] ${asistPct < 85 && attStats.total > 0 ? 'text-red-600 bg-red-50' : 'text-emerald-700'}">${asistPct}%</td>
 <td class="border border-gray-400 text-center text-[8px] ${situationColor} uppercase font-extrabold px-1">${situation}</td>
 </tr>
 `;
 }).join('');

 document.getElementById('print-area').innerHTML = `
 <div class="p-4 bg-white text-black text-xs select-none">
 <div class="flex items-center justify-between border-b-2 border-blue-900 pb-3 mb-4">
 <div class="flex items-center gap-2">
 <img src="${getSchoolLogoUrl()}" class="w-10 h-14 object-contain">
 <div>
 <h1 class="text-xs font-extrabold text-blue-900 uppercase">Escuela García Hurtado de Mendoza</h1>
 <p class="text-[8px] text-gray-500 uppercase font-semibold">Osorno, Región de Los Lagos, Chile | RBD: 7337-7</p>
 </div>
 </div>
 <div class="text-right">
 <h2 class="text-xs font-extrabold uppercase tracking-wide">Acta de Calificaciones</h2>
 <p class="text-[9px] text-blue-900 font-bold uppercase">Curso: ${courseName} • ${semLabel}</p>
 </div>
 </div>

 <table class="w-full border-collapse text-[8px] border border-gray-400">
 <thead>
 <tr class="bg-gray-100 text-gray-700 uppercase">
 <th class="border border-gray-400 text-center px-1 py-1 w-6 font-bold">N°</th>
 <th class="border border-gray-400 text-left px-2 py-1 min-w-[100px] font-bold">Estudiante</th>
 <th class="border border-gray-400 text-center px-1 py-1 w-18 font-bold">RUT</th>
 ${subHeadersHtml}
 <th class="border border-gray-400 text-center px-1 py-1 w-10 font-black bg-blue-100 text-blue-950">Prom.</th>
 <th class="border border-gray-400 text-center px-1 py-1 w-10 font-bold bg-gray-200">% Asist.</th>
 <th class="border border-gray-400 text-center px-1 py-1 w-16 font-bold bg-gray-200">Situación</th>
 </tr>
 </thead>
 <tbody>
 ${rowsHtml}
 </tbody>
 </table>

 <div class="grid grid-cols-3 gap-6 text-center text-[8px] font-bold text-gray-600 mt-16">
 <div>
 <div class="w-24 mx-auto border-t border-gray-400 pt-0.5 mt-8"></div>
 <p>${escapeHtml(getTeacherFullName())}</p>
 <p class="text-[7px] font-normal">Profesor(a) Jefe</p>
 </div>
 <div>
 <div class="w-24 mx-auto border-t border-gray-400 pt-0.5 mt-8"></div>
 <p>Secretaría de Estudios</p>
 </div>
 <div>
 <div class="w-24 mx-auto border-t border-gray-400 pt-0.5 mt-8"></div>
 <p>Firma Dirección</p>
 </div>
 </div>
 </div>
 `;
 triggerPrintAfterImagesLoad();
}

function exportToExcel() {
 const filtered = getFilteredStudents();
 if (filtered.length === 0) {
 showToast('No hay datos en este curso para exportar.', 'error');
 return;
 }

 const currentObj = GRADES.find(g => g.id === state.currentGrade);
 const period = state.currentSemester || 'S1';
 const year = state.schoolYear || 2026;
 const semTag = period === 'ANUAL' ? `Anual_${year}` : (period === 'S2' ? `2do_Semestre_${year}` : `1er_Semestre_${year}`);

 let csvContent = "\uFEFF";
 const headers = ["N°", "Nombre de Alumno", "RUT"];
 SUBJECTS.forEach(sub => headers.push(`Promedio ${sub.name}`));
 headers.push("Clases Totales", "Clases Asistidas", "Justificados", "% Asistencia", "Justificativos / Obs.", "Situación Final");
 csvContent += headers.join(";") + "\n";

 filtered.forEach((student, index) => {
 const row = [index + 1, `"${student.name}"`, `"${student.rut}"`];
 let totalGeneral = 0;
 let numericSubjectsCount = 0;
 let reprobatedCount = 0;

 SUBJECTS.forEach(subj => {
 const avgVal = getCombinedSubjectAverage(student.id, subj.id, period);
 const isConcept = subj.type === 'concept';
 if (avgVal !== null) {
 if (isConcept) {
 row.push(avgVal);
 if (avgVal === 'I') reprobatedCount++;
 } else {
 row.push(Number(avgVal).toFixed(1));
 totalGeneral += Number(avgVal);
 numericSubjectsCount++;
 if (Number(avgVal) < 4.0) reprobatedCount++;
 }
 } else {
 row.push("-");
 }
 });

 const attStats = typeof getStudentAttendanceStats === 'function'
 ? getStudentAttendanceStats(student, period === 'ANUAL' ? null : period)
 : { total: 45, attended: 45, justified: 0, pct: 100 };
 const total = attStats.total;
 const attended = attStats.attended;
 const pct = attStats.pct;
 const obs = (period === 'ANUAL'
 ? [student.attendanceObs?.S1, student.attendanceObs?.S2].filter(Boolean).join(' | ')
 : (student.attendanceObs?.[period] || '')).replace(/"/g, "'");
 const generalAvg = numericSubjectsCount > 0 ? (totalGeneral / numericSubjectsCount) : 0;

 let situation = "Aprobado";
 if (pct < 85 && total > 0) situation = "Reprobado por Asistencia";
 else if (generalAvg < 4.0 && generalAvg > 0) situation = "Reprobado por Rendimiento";
 else if (reprobatedCount >= 3) situation = "Reprobado";

 row.push(total, attended, attStats.justified, `${pct}%`, `"${obs}"`, situation);
 csvContent += row.join(";") + "\n";
 });

 const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
 const url = URL.createObjectURL(blob);
 const link = document.createElement("a");
 link.setAttribute("href", url);
 link.setAttribute("download", `Planilla_${currentObj.name.replace(/\s+/g, '_')}_${semTag}_GHM_Osorno.csv`);
 document.body.appendChild(link);
 link.click();
 document.body.removeChild(link);
 showToast(`Planilla de ${currentObj.name} (${year}) exportada con éxito.`, 'success');
}

function downloadBackup() {
 const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state));
 const dlAnchorElem = document.createElement('a');
 dlAnchorElem.setAttribute("href", dataStr);
 dlAnchorElem.setAttribute("download", `respaldo_multigrado_sistema_notas_${state.schoolYear || 2026}.json`);
 dlAnchorElem.click();
 showToast('Copia de respaldo total descargada correctamente.', 'success');
}

function importBackup(event) {
 const file = event.target.files[0];
 if (!file) return;

 const reader = new FileReader();
 reader.onload = function(e) {
 try {
 const importedState = JSON.parse(e.target.result);
 if (importedState.students && importedState.grades) {
 pushHistorySnapshot();
 state = importedState;
 normalizeState();
 syncState();
 buildGradeSelector();
 renderAll();
 showToast('Respaldo cargado correctamente con éxito.', 'success');
 } else {
 showToast('Archivo de respaldo inválido.', 'error');
 }
 } catch (error) {
 showToast('Ocurrió un error al procesar el archivo.', 'error');
 }
 };
 reader.readAsText(file);
}
