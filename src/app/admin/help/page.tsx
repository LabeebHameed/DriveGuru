import Link from "next/link";
import { IconArrowUpRight as ArrowUpRight, IconBook as BookOpen, IconCalendarWeek as CalendarDays, IconCar as CarFront, IconWallet as Wallet, IconMapPin as MapPinned } from "@tabler/icons-react";
import { AdminShell } from "@/components/shell/admin-shell";
import { Empty, SearchForm } from "@/features/admin/ui";
import { matchesSearch } from "@/features/admin/list";
import { requireRole } from "@/server/auth/session";

export const metadata = {title: "Help"};

const topics = [
  { name: "Learners & enquiries", icon: BookOpen, guides: [
    ["Follow up an enquiry", "Open Enquiries and select Follow-ups due. Choose a learner to review their details, change the status or arrange a trial.", "/admin/students?status=enquiries&due=1"],
    ["Enrol a learner", "Choose Add and enrol directly, or use Convert to student on an enquiry. Check the course, licence and initial payment before saving.", "/admin/students"],
    ["Record a learner’s licence", "Open the learner, select Licence progress and enter the licence number and issue date. Save to see the expiry and test eligibility dates.", "/admin/students"],
    ["Upload a document", "Open the student profile and choose Documents, then Upload. Pick the document type and attach an image or PDF.", "/admin/students"],
  ]},
  { name: "Scheduling", icon: CalendarDays, guides: [
    ["Book a lesson", "Choose the day and select an opening or Book lesson. Pick a time and a learner. Check the eligible instructor and vehicle before confirming.", "/admin/schedule"],
    ["Move a lesson", "Select a scheduled lesson on the board or agenda. Choose Move, enter the new date and time, then Move lesson. Check for a conflict message.", "/admin/schedule"],
    ["Mark instructor leave", "Choose Mark leave, select an instructor and enter the first and last day. Check Schedule for lessons needing reassignment.", "/admin/instructors"],
  ]},
  { name: "Vehicles & paperwork", icon: CarFront, guides: [
    ["Update insurance or service dates", "Open the vehicle under Needs attention. Choose Edit, update the document or service date and save.", "/admin/vehicles?status=attention"],
    ["Report a breakdown", "Open the vehicle and go to Maintenance & costs. Choose Report under Breakdowns and check the reassignment result.", "/admin/vehicles"],
  ]},
  { name: "Billing & reports", icon: Wallet, guides: [
    ["Take a payment or print an invoice", "Open a student’s balance. Choose New payment to record the amount and method, or View invoices to open and print a bill.", "/admin/students?status=dues"],
    ["Download or share a report", "Select the reporting period. Download CSV exports the data. Share link creates a read-only link for seven days.", "/admin/reports"],
    ["Change course fees", "Select a course and review Pricing and fees. Save course applies the changes. Cancel restores the saved values.", "/admin/courses"],
  ]},
  { name: "Fleet map", icon: MapPinned, guides: [
    ["Inspect a simulated vehicle", "Select a car or fleet alert to centre it and see the learner, instructor, practice topic and time remaining. The 10 km circle stays centred on the school. Booking availability comes from Schedule.", "/admin"],
    ["Navigate the map", "Drag to pan, scroll to zoom or Shift-drag to zoom into a region. With the map focused use arrow keys, + or −, and Home to return to school.", "/admin"],
  ]},
] as const;

export default async function Help({searchParams}: {searchParams: Promise<{q?:string}>}) {
  await requireRole("admin");
  const {q} = await searchParams;
  const results = topics.map(t => ({...t, guides:t.guides.filter(([name,text]) => matchesSearch(q,t.name,name,text))})).filter(t => t.guides.length);
  return <AdminShell title="Help" actions={<SearchForm q={q} placeholder="Search guides" />}>
    <div className="guidebook">
      <nav>{results.map(t => <a key={t.name} href={"#"+t.name.split(" ")[0]}><t.icon size={17}/>{t.name}</a>)}</nav>
      <div>
        {!results.length && <Empty>No matching guides. <Link href="/admin/help">Show all guides</Link></Empty>}
        {results.map(t => <section id={t.name.split(" ")[0]} key={t.name}>
          <h2>{t.name}</h2>
          {t.guides.map(([name,text,href]) => <details key={name} open={!!q}>
            <summary>{name}</summary><p>{text}</p><Link href={href}>Open {href.split("/")[2]?.split("?")[0] ?? "dashboard"} <ArrowUpRight size={14}/></Link>
          </details>)}
        </section>)}
      </div>
    </div>
  </AdminShell>;
}
