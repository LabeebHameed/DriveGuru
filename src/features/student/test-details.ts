export type LicenceRecord = {
  stage: string;
  issued: string | null;
  expires: string | null;
  eligible: string | null;
  finalDate: string | null;
  attempts: number;
  vehicle: string | null;
  learnerDate: string | null;
};

export function demoTests(issued: string, vehicle: string): LicenceRecord {
  const day = new Date(issued);
  const afterDays = (days: number) => new Date(day.getTime() + days * 86400000).toISOString().slice(0, 10);
  const expiry = new Date(issued);
  expiry.setUTCMonth(day.getUTCMonth() + 6, 1);
  const last = new Date(Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth() + 1, 0));
  expiry.setUTCDate(Math.min(day.getUTCDate(), last.getUTCDate()));
  return {
    stage: "test_booked", issued, learnerDate: issued,
    expires: expiry.toISOString().slice(0, 10), eligible: afterDays(30),
    finalDate: afterDays(35), attempts: 0, vehicle,
  };
}

export function testStatus(record: LicenceRecord, today: string) {
  const { stage, issued, expires, eligible, finalDate } = record;
  const passed = stage === "test_passed" || stage === "dl_issued";
  const expired = !!expires && today > expires;
  const learner = issued ? "Passed" : stage === "ll_applied" ? "Applied" : "Pending";
  if (passed) return { learner, final: "Passed", next: stage === "dl_issued" ? "Driving licence issued." : "Your driving test is complete." };
  if (expired) return { learner: "Licence expired", final: "On hold", next: "Contact the school about your expired learner’s licence." };
  if (stage === "test_failed") return { learner, final: "Retest needed", next: "Ask your instructor about extra practice and a new test date." };
  if (stage === "test_booked" && finalDate) {
    if ((eligible && finalDate < eligible) || (expires && finalDate > expires)) {
      return { learner, final: "Check booking", next: "The booking is outside the licence dates. Confirm it with the school." };
    }
    if (finalDate < today) return { learner, final: "Awaiting result", next: "Check with the school for your driving test result." };
    return { learner, final: finalDate === today ? "Today" : "Booked", next: "Confirm your appointment time and meeting point with the school." };
  }
  if (!issued) return { learner, final: "Not booked", next: "Prepare for the learner’s test by reviewing road signs and traffic rules." };
  return { learner, final: eligible && today >= eligible ? "Eligible" : "Not booked", next: "Contact the school to arrange your driving test." };
}
