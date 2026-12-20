import {eq} from "drizzle-orm"
import {getDb,users,courses,enrollments,lessons,lessonNotes} from "./index"
import {hashPassword} from "../server/auth/password"

export async function seedWrapped(){
 if(process.env.PGLITE_DIR && process.env.PGLITE_DIR!=="memory://")throw Error("Use default local demo database")
 if(process.env.NODE_ENV==="production"||process.env.DATABASE_URL||process.env.DRIVEGURU_LOCAL_DEMO!=="yes")throw Error("Local demo only")
 const db=await getDb()
 const passwordHash=await hashPassword("driveguru")
 await db.transaction(async tx=>{
 const [sam]=await tx.select().from(users).where(eq(users.email,"sam.instructor@driveguru.test"))
 const [course]=await tx.select().from(courses).where(eq(courses.name,"Car Learner"))
 if(!course||sam?.role!=="instructor")throw Error("Missing demo course or instructor")
 const n=course.lessonCount
 if(n==null||n<2)throw Error("Expected multiple lessons")
 const since=Date.now()-(n+1)*86400000
 const [s]=await tx.insert(users).values({name:"Asha Menon",email:"asha.wrapped@driveguru.test",passwordHash,role:"student",createdAt:new Date(since)}).returning()
 const [e]=await tx.insert(enrollments).values({studentId:s!.id,courseId:course.id,status:"completed",createdAt:new Date(since),graduationMessage:"You used to pause halfway into a parking bay. On your last drive you lined up, checked both mirrors and parked in one smooth turn. Proud of you! — Sam"}).returning()
 for(let i=1;i<=n;i++){
 const startsAt=new Date(since+i*86400000); startsAt.setUTCHours(4,30,0,0)
 const score=2+Math.floor(3*(i-1)/(n-1))
 const [l]=await tx.insert(lessons).values({enrollmentId:e!.id,instructorId:sam.id,startsAt,durationMinutes:course.lessonMinutes,driveStartedAt:startsAt,driveEndedAt:new Date(+startsAt+course.lessonMinutes*60000),drivenKm:7+i%6,status:"completed",stopStatus:"done"}).returning()
 await tx.insert(lessonNotes).values({lessonId:l!.id,instructorId:sam.id,skills:{reverse_parking:score,braking:Math.min(5,score+1)},overall:score,remarks:i===n?"Excellent reverse parking.":i%3?"Check both mirrors before reversing.":"Release the clutch slowly."})
 }
 })
}
