import {and,eq,desc,asc,inArray} from "drizzle-orm"
import {getDb,users,enrollments,lessons,lessonNotes} from "@/db"
import {recap} from "./recap"
import {Wrapped} from "./wrapped"

export async function Graduation({studentId}:{studentId:string}){
 const db=await getDb()
 const [e]=await db.select().from(enrollments).where(and(eq(enrollments.studentId,studentId),eq(enrollments.status,"completed"))).orderBy(desc(enrollments.createdAt)).limit(1)
 if(!e)return <p>No active course. Contact the school to check your enrolment.</p>
 const rows=await db.select({start:lessons.driveStartedAt,end:lessons.driveEndedAt,km:lessons.drivenKm,remarks:lessonNotes.remarks,skills:lessonNotes.skills})
 .from(lessons).leftJoin(lessonNotes,eq(lessonNotes.lessonId,lessons.id))
 .where(and(eq(lessons.enrollmentId,e.id),eq(lessons.status,"completed"),inArray(lessons.kind,["course","extra","refresher"]))).orderBy(asc(lessons.startsAt))
 if(!rows.length)return <p>Graduated · No driving records available.</p>
 // Preview only on the seeded local student. Never modify lesson records.
 if (process.env.NODE_ENV === "development" && !process.env.DATABASE_URL) {
   const [demo] = await db.select({id: users.id}).from(users)
     .where(and(eq(users.id, studentId), eq(users.email, "adithyan.student@driveguru.test")))
   if (demo && rows.length === 20) {
     const preview = recap(rows.map((_, index) => ({
       km: 7 + (index + 1) % 6,
       minutes: 45,
       skills: {reverse_parking: 2 + Math.floor(3 * index / 19)},
       remarks: index === 19 ? "Excellent reverse parking." :
         (index + 1) % 3 ? "Check both mirrors before reversing." : "Release the clutch slowly."
     })))
     return <Wrapped data={preview} demo note="You lined up, checked both mirrors and parked in one smooth turn. Proud of you!" />
   }
 }
 const data=recap(rows.map(r=>({...r,skills:r.skills??{},minutes:r.start&&r.end?(r.end.getTime()-r.start.getTime())/60000:null})))
 return <Wrapped data={data} note={e.graduationMessage}/>
}
