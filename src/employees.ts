import { NotFoundError } from "./errors";

/** Fake employee directory for the lab. Names are placeholders, not real people. */
export interface Employee {
  id: string;
  name: string;
  department: string;
  /** Monthly expense budget in THB. */
  monthlyBudget: number;
}

const EMPLOYEES: Employee[] = [
  { id: "EMP-001", name: "สมชาย ใจดี", department: "Sales", monthlyBudget: 5000 },
  { id: "EMP-002", name: "สมหญิง รักงาน", department: "Consulting", monthlyBudget: 8000 },
  { id: "EMP-003", name: "มานะ ขยันยิ่ง", department: "Sales", monthlyBudget: 6000 },
  { id: "EMP-004", name: "ปิติ สุขใจ", department: "IT", monthlyBudget: 3000 },
  { id: "EMP-005", name: "ชูใจ ตั้งใจ", department: "Delivery", monthlyBudget: 7000 },
];

export function listEmployees(): Employee[] {
  return EMPLOYEES;
}

export function getEmployee(id: string): Employee {
  const employee = EMPLOYEES.find((e) => e.id === id);
  if (!employee) {
    throw new NotFoundError(`Employee ${id}`);
  }
  return employee;
}
