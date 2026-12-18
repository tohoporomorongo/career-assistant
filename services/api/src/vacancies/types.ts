export interface Vacancy {
  id: number;
  title: string;
  company: string;
  city: string;
  format: "remote" | "hybrid" | "on-site";
  salary_from: number;
  salary_to: number;
  currency: string;
  salary_period: "year" | "month";
  experience: string;
  text: string;
}

export type VacancyCard = Pick<
  Vacancy,
  "id" | "title" | "company" | "city" | "format"
> & { salary: string };
