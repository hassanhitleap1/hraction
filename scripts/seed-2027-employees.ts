import ExcelJS from 'exceljs'
import { PrismaClient, type Role } from '@prisma/client'
import { DEPARTMENTS, RETAIL_BRANCHES } from '../shared/business/org'
import { normalizePhone } from '../shared/business/phone'
import { hashPassword } from '../shared/business/password'
import { parseSheetDate } from '../shared/business/importUsers'

const prisma = new PrismaClient()
const file = process.argv.slice(2).find(arg => !arg.startsWith('--'))
const updateExisting = process.argv.includes('--update')
const useSocialSecuritySalary = process.argv.includes('--use-ssc-salary')
const syncRoles = process.argv.includes('--sync-roles')
const dryRun = process.argv.includes('--dry-run')

type CellValue = string | number | Date | null
interface EmployeeRow {
  row: number
  name: string
  phone: string
  email: string | null
  position: string | null
  hireDate: Date | null
  baseSalary: number | null
  departmentCode: string | null
  branchCode: string | null
  role: Role
}
interface ParsedWorkbook {
  employees: EmployeeRow[]
  invalidPhoneRows: number[]
}

function valueOf(input: unknown): CellValue {
  if (input === null || input === undefined) return null
  if (input instanceof Date || typeof input === 'number') return input
  if (typeof input === 'string') return input.trim() || null
  if (typeof input === 'object') {
    const cell = input as Record<string, unknown>
    if ('result' in cell) return valueOf(cell.result)
    if (Array.isArray(cell.richText)) return (cell.richText as { text: string }[]).map(item => item.text).join('').trim() || null
    if ('text' in cell) return valueOf(cell.text)
  }
  return String(input).trim() || null
}

function headerKey(value: CellValue): string {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[أإآٱ]/g, 'ا')
    .trim()
    .toLocaleLowerCase()
    .replace(/[\s_]+/g, ' ')
}

function normalizeCompany(value: string | null): string {
  return (value ?? '').trim().toLocaleLowerCase().replace(/[\s_.-]+/g, ' ')
}

function companyAssignment(company: string | null): { departmentCode: string | null, branchCode: string | null } {
  const key = normalizeCompany(company)
  const branches: Record<string, string> = {
    'mobile 7th': '7th_mobile',
    'mobile city mall': '7th_city_mall',
    'express 7th': '7th_express',
    'express marka': 'express_marka',
    'express university': 'express_university',
  }
  if (branches[key]) return { departmentCode: 'retail', branchCode: branches[key]! }
  if (key === 'action media') return { departmentCode: 'media', branchCode: null }
  if (key === 'action bridge') return { departmentCode: 'b2b', branchCode: null }
  if (['action mobile', 'action market', 'action express'].includes(key)) return { departmentCode: 'retail', branchCode: null }
  return { departmentCode: null, branchCode: null }
}

function roleFromPosition(position: string | null): Role {
  const title = (position ?? '').trim().toLocaleLowerCase()
  if (title === 'ceo') return 'CEO'
  if (title === 'hr officer') return 'HR'
  if (['call center manager', 'maintenance manager', 'b2b sales manager', 'branch manager', 'e-commerce manager'].includes(title)) return 'DIRECTOR'
  return 'EMPLOYEE'
}

function parseSalary(value: CellValue): number | null {
  if (value === null) return null
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null
  const number = Number(value.replace(/[^\d.,-]/g, '').replace(/,(?=\d{3}(?:\D|$))/g, '').replace(',', '.'))
  return Number.isFinite(number) && number >= 0 ? number : null
}

function columnFor(headers: CellValue[], ...labels: string[]): number {
  const aliases = labels.map(headerKey)
  return headers.findIndex(value => aliases.includes(headerKey(value)))
}

async function parseEmployees(): Promise<ParsedWorkbook> {
  if (!file) throw new Error('Usage: npm run seed:employees -- <2027.xlsx> [--dry-run] [--update] [--use-ssc-salary] [--sync-roles]')

  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(file)
  const sheet = workbook.worksheets.find(item => item.state === 'visible')
  if (!sheet) throw new Error('The workbook has no visible worksheet.')

  let headerRow = 0
  let columns: Record<string, number> = {}
  for (let rowNumber = 1; rowNumber <= Math.min(sheet.rowCount, 20); rowNumber++) {
    const headers = sheet.getRow(rowNumber).values.slice(1).map(valueOf)
    const found = {
      name: columnFor(headers, 'اسم الموظف'),
      phone: columnFor(headers, 'التلفون'),
      email: columnFor(headers, 'البريد الالكتروني', 'email', 'e-mail'),
      position: columnFor(headers, 'المسمى الوظيفي'),
      hireDate: columnFor(headers, 'تاريخ التعيين', 'تاريخ المباشرة', 'تاريخ التعين', 'hire date', 'joining date', 'start date'),
      company: columnFor(headers, 'اسم الشركة'),
      status: columnFor(headers, 'الحالة'),
      salary: columnFor(headers, 'الراتب الخاضع'),
    }
    if (found.name >= 0 && found.phone >= 0) {
      // This workbook has a grouped heading row followed by a repeated detail header.
      // Keep the last matching row so the first employee row is not mistaken for a header.
      headerRow = rowNumber
      columns = found
    }
  }
  if (!headerRow) throw new Error('Could not find the employee name and phone headers in the first 20 rows.')

  const employees: EmployeeRow[] = []
  const invalidPhoneRows: number[] = []
  const seenPhones = new Set<string>()
  for (let rowNumber = headerRow + 1; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber)
    const get = (key: string) => columns[key] === undefined || columns[key]! < 0 ? null : valueOf(row.getCell(columns[key]! + 1).value)
    const rawName = get('name')
    if (!rawName) continue

    const phone = normalizePhone(get('phone'))
    if (!phone) {
      invalidPhoneRows.push(rowNumber)
      continue
    }
    if (seenPhones.has(phone)) throw new Error(`Duplicate phone number in workbook row ${rowNumber}. No database rows were written.`)
    seenPhones.add(phone)

    const positionValue = get('position')
    const companyValue = get('company')
    const assignment = companyAssignment(companyValue === null ? null : String(companyValue))
    const salary = parseSalary(get('salary'))
    const hireDate = parseSheetDate(get('hireDate'))
    const emailValue = get('email')

    employees.push({
      row: rowNumber,
      name: String(rawName).trim(),
      phone,
      email: emailValue ? String(emailValue).trim() : null,
      position: positionValue ? String(positionValue).trim() : null,
      hireDate,
      baseSalary: useSocialSecuritySalary ? salary : null,
      departmentCode: assignment.departmentCode,
      branchCode: assignment.branchCode,
      role: roleFromPosition(positionValue ? String(positionValue) : null),
    })
  }
  if (!employees.length) throw new Error('No employee rows were found below the header row.')
  return { employees, invalidPhoneRows }
}

async function main() {
  const { employees, invalidPhoneRows } = await parseEmployees()
  if (dryRun) {
    console.log(`Workbook validation complete. Employee rows ready: ${employees.length}; rows skipped for invalid or missing phone: ${invalidPhoneRows.length ? invalidPhoneRows.join(', ') : 'none'}; no database rows were written.`)
    return
  }

  const departments = new Map<string, number>()
  for (const [sortOrder, department] of DEPARTMENTS.entries()) {
    const saved = await prisma.department.upsert({
      where: { code: department.code },
      update: { nameAr: department.nameAr, nameEn: department.nameEn, hasBranches: !!department.hasBranches, sortOrder },
      create: { code: department.code, nameAr: department.nameAr, nameEn: department.nameEn, hasBranches: !!department.hasBranches, sortOrder },
    })
    departments.set(department.code, saved.id)
  }

  const branches = new Map<string, { id: number, departmentId: number }>()
  const retailDepartmentId = departments.get('retail')!
  for (const [sortOrder, branch] of RETAIL_BRANCHES.entries()) {
    const saved = await prisma.branch.upsert({
      where: { code: branch.code },
      update: { nameAr: branch.nameAr, nameEn: branch.nameEn, sortOrder, departmentId: retailDepartmentId },
      create: { code: branch.code, nameAr: branch.nameAr, nameEn: branch.nameEn, sortOrder, departmentId: retailDepartmentId },
    })
    branches.set(branch.code, { id: saved.id, departmentId: saved.departmentId })
  }

  let created = 0
  let updated = 0
  let skipped = 0
  let missingSalary = 0
  for (const employee of employees) {
    const branch = employee.branchCode ? branches.get(employee.branchCode) : undefined
    const departmentId = employee.departmentCode ? departments.get(employee.departmentCode) ?? null : branch?.departmentId ?? null
    const profile = {
      name: employee.name,
      email: employee.email,
      position: employee.position,
      departmentId,
      branchId: branch?.id ?? null,
      hireDate: employee.hireDate,
      ...(employee.baseSalary !== null ? { baseSalary: employee.baseSalary } : {}),
      ...(syncRoles ? { role: employee.role } : {}),
    }

    const existing = await prisma.user.findUnique({ where: { phone: employee.phone }, select: { id: true, email: true, hireDate: true } })
    if (existing && !updateExisting) {
      const missingProfileFields = {
        ...(!existing.email?.trim() && employee.email ? { email: employee.email } : {}),
        ...(existing.hireDate === null && employee.hireDate ? { hireDate: employee.hireDate } : {}),
      }
      if (Object.keys(missingProfileFields).length) {
        await prisma.user.update({ where: { id: existing.id }, data: missingProfileFields })
        updated++
      }
      else {
        skipped++
      }
      continue
    }
    if (existing) {
      await prisma.user.update({ where: { id: existing.id }, data: profile })
      updated++
      continue
    }

    await prisma.user.create({
      data: {
        ...profile,
        role: employee.role,
        phone: employee.phone,
        passwordHash: await hashPassword(employee.phone),
        mustChangePassword: true,
      },
    })
    if (employee.baseSalary === null) missingSalary++
    created++
  }

  console.log(`Employee seed complete. Valid employee rows: ${employees.length}; created: ${created}; updated: ${updated}; skipped existing: ${skipped}; skipped for invalid or missing phone: ${invalidPhoneRows.length ? invalidPhoneRows.join(', ') : 'none'}; salary omitted: ${missingSalary}.`)
  if (!useSocialSecuritySalary) console.log('Social Security salary values were not used. Pass --use-ssc-salary to map them to baseSalary.')
  if (!syncRoles) console.log('Existing account roles were preserved. Pass --sync-roles to update roles from clear job titles.')
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'Employee seed failed.')
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
