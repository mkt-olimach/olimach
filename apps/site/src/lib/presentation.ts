import type { CourseCategory } from "@olimach/schemas";
import { modalityLabel } from "../content/courses";
import type { SiteCourse } from "../content/courses";

const GROUPS: Array<{ category: CourseCategory; title: string; note?: string }> = [
  { category: "nr", title: "Normas Regulamentadoras" },
  { category: "profissionalizante", title: "Profissionalizantes" },
  { category: "parceria", title: "Cursos técnicos em parceria", note: "Oferecidos com instituição parceira, que emite o certificado." },
];

/** Grupos na ordem da apresentacao; NRs pelo numero, o resto por nome. Grupo sem curso nao aparece. */
export function groupCourses(courses: SiteCourse[]) {
  const key = (c: SiteCourse) => (c.category === "nr" ? `${c.tag} ${c.name}` : c.name);
  return GROUPS.map((group) => ({
    ...group,
    courses: courses.filter((c) => c.category === group.category).sort((a, b) => key(a).localeCompare(key(b), "pt-BR", { numeric: true })),
  })).filter((group) => group.courses.length > 0);
}

export function validityLabel(months: number): string {
  if (months % 12 === 0) return months === 12 ? "1 ano" : `${months / 12} anos`;
  return months === 1 ? "1 mês" : `${months} meses`;
}

export function courseFacts(course: SiteCourse): string[] {
  const facts: string[] = [];
  if (course.workloadHours) facts.push(`${course.workloadHours} h`);
  if (course.modality) facts.push(modalityLabel[course.modality]);
  // Curso em parceria nao recebe certificado da escola.
  if (course.validityMonths && course.category !== "parceria") facts.push(`Validade de ${validityLabel(course.validityMonths)}`);
  return facts;
}
