import path from "path";
import fs from "fs";
import { getApplicationVersionById } from "../repositories/version.repository";
import { insertNewTransaction } from "../repositories/transaction.repository";
import { insertLearningAgreement, getDocumentByVersionAndType, deleteTranscriptRecordsById } from "../repositories/documents.repository";
import { getDocumentByDocumentId  } from "../repositories/documents.repository";
import { getApplicationById } from "../repositories/application.repository";
import { getMappingByVersionId } from "../repositories/exams.repository";
import { getUserById } from "../repositories/user.repository";
import { getUniversityById } from "../repositories/universities.repository";
import { STATES } from "../config/STATE";
import { getMappingDetail } from "../repositories/version.repository"   

export const UploadLearningAgreement = async (
     version_id: number,
     file: Express.Multer.File,
     user_id : number
    ) => {

        const infoApplicationVersion = await getApplicationVersionById(version_id);
        if (infoApplicationVersion === null) {
            const error = new Error("version_id not found") as any;
            error.statusCode = 404;
            throw error;
        }
        const document = await getDocumentByVersionAndType(version_id, "LEARNING_AGREEMENT");
        if (document !== null) {
            const error = new Error("The Learning Agreement has already been uploaded. ") as any;
            error.statusCode = 400;
            throw error;
        }

        const application = await getApplicationById(infoApplicationVersion.application_id);
        if (application === null) {
            const error = new Error("Application not found") as any;
            error.statusCode = 404;
            throw error;
        }

        if (!(
            Number(application.current_state_id) === STATES.CREATED ||
            Number(application.current_state_id) === STATES.AWAITING_LEARNING_AGREEMENT_APPROVAL_BY_REFERENT ||
            Number(application.current_state_id) === STATES.AWAITING_LEARNING_AGREEMENT ||
            Number(application.current_state_id) === STATES.AWAITING_CHANGES_APPROVAL
            )
        ) { 
            const error = new Error("The application is not in the correct state for uploading the Learning Agreement.") as any;
            error.statusCode = 409;
            throw error;  
        }

        const currentState = application.current_state_id;
        let newState: number;

        if (Number(application.current_state_id) === STATES.CREATED) 
            newState = STATES.AWAITING_LEARNING_AGREEMENT_APPROVAL_BY_REFERENT;
        else if (Number(application.current_state_id) === STATES.AWAITING_LEARNING_AGREEMENT)
            newState = STATES.AWAITING_CHANGES_APPROVAL;
        else 
            newState = Number(application.current_state_id);


        const reason = "Learning Agreement uploaded";

        const relativeFilePath = `learning_agreements/${file.filename}`;

        const newLearningAgreement = await insertLearningAgreement(
            version_id,
            file.fieldname,
            relativeFilePath,
            file.originalname,
            file.mimetype,
            file.size,
            infoApplicationVersion.application_id,
            user_id,
            currentState,
            newState,
            reason
        );

        return newLearningAgreement;
    }

export const getLearningAgreementUploadStatus = async (
    version_id: number,
    user_id: number
) => {
    const version = await getApplicationVersionById(version_id);
    if (!version) {
        const error = new Error("Version not found") as any;
        error.statusCode = 404;
        throw error;
    }

    const application = await getApplicationById(version.application_id);
    if (!application) {
        const error = new Error("Application not found") as any;
        error.statusCode = 404;
        throw error;
    }

    if (Number(application.student_id) !== Number(user_id)) {
        const error = new Error("User is not authorized to access this application version") as any;
        error.statusCode = 403;
        throw error;
    }

    const document = await getDocumentByVersionAndType(
        version_id,
        "LEARNING_AGREEMENT"
    );

    return { uploaded: document !== null };
};

export const getDocumentFileService = async (
    version_id: number,
    document_id: number
) => {
    const document = await getDocumentByDocumentId(document_id);
    if (!document) {
        const error = new Error("Document not found") as any;
        error.statusCode = 404;
        throw error;
    }

    if (Number(document.version_id) !== Number(version_id)) {
        const error = new Error("Document does not belong to the specified version") as any;
        error.statusCode = 400;
        throw error;
    }

    const absolutePath = path.join(process.cwd(), "uploads", document.file_path);


    if (!fs.existsSync(absolutePath)) {
        const error = new Error("File missing on server storage") as any;
        error.statusCode = 404;
        throw error;
    }

    return {
        absolutePath,
        original_name: document.original_name,
        mime_type: document.mime_type,
    };
};

export const getDocumentLearningAgreement = async (
    version_id: number,
    userId: number
) => {

    const version = await getApplicationVersionById(version_id);
    if (!version) {
        const error = new Error("Version not found") as any;
        error.statusCode = 404;
        throw error;
    }

    const application = await getApplicationById(version.application_id);
    if (!application) {
        const error = new Error("Application not found") as any;
        error.statusCode = 404;
        throw error;
    }

    const authenticatedUser = await getUserById(userId);
    if (!authenticatedUser) {
        const error = new Error("User not found") as any;
        error.statusCode = 404;
        throw error;
    }

    const isAuthorized =
        (authenticatedUser.role === "students" &&
            Number(application.student_id) === Number(userId)) ||
        (authenticatedUser.role === "referents" &&
            Number(application.referent_id) === Number(userId)) ||
        authenticatedUser.role === "staff";

    if (!isAuthorized) {
        const error = new Error("User is not authorized to access this learning agreement") as any;
        error.statusCode = 403;
        throw error;
    }

    const mapping = await getMappingByVersionId(version_id);
    if (!mapping) {
        const error = new Error("Mapping not found for the given version") as any;
        error.statusCode = 404;
        throw error;
    }

    const student = await getUserById(Number(application.student_id));
    if (!student) {
        const error = new Error("Student not found") as any;
        error.statusCode = 404;
        throw error;
    }

    const referent = await getUserById(Number(application.referent_id));
    const university = await getUniversityById(Number(application.host_institution_id));


    const mappings = [];

    for (const item of mapping.mappings) {

        const courses = await getMappingDetail(
        Number(item.mapping_id)
        );

        mappings.push({
            mapping_id: item.mapping_id,

            cafoscari_courses: courses.filter(
                course => course.course_type === "cafoscari"
            ),

            foreign_courses: courses.filter(
                course => course.course_type === "foreign"
            )
        });
    }

    const cafoscariCourses = Array.from(
        new Map(
            mappings
                .flatMap(mapping => mapping.cafoscari_courses)
                .map(course => [
                    String(course.university_courses_id),
                    course
                ])
        ).values()
    );

    const foreignCourses = Array.from(
        new Map(
            mappings
                .flatMap(mapping => mapping.foreign_courses)
                .map(course => [
                    String(course.university_courses_id),
                    course
                ])
        ).values()
    );

    const totalCafoscariCredits = cafoscariCourses.reduce(
        (total, course) => total + Number(course.credits),
        0
    );

    const totalForeignCredits = foreignCourses.reduce(
        (total, course) => total + Number(course.credits),
        0
    );

    return {
        application: {
            application_id: application.application_id,
            academic_year: application.academic_year,
            expected_mobility_period: application.expected_mobility_period,
            arrival_date: application.arrival_date,
            departure_date: application.departure_date
        },

        version: {
            version_id: version.version_id,
            version_number: version.version_number,
            is_active: version.is_active
        },

        student: {
            user_id: student.user_id,
            name: student.name,
            lastname: student.lastname,
            email: student.email
        },

        referent: {
            user_id: referent.user_id,
            name: referent.name,
            lastname: referent.lastname,
            email: referent.email
        },

        host_institution: university,

        mappings: mappings,

        cafoscari_courses: cafoscariCourses,

        foreign_courses: foreignCourses,

        total_credits: {
            cafoscari: totalCafoscariCredits,
            foreign: totalForeignCredits
        }
    };
}

export const getDocumentRecordsFile = async (
    version_id: number,
    userId: number
) => {

    const version = await getApplicationVersionById(version_id);
    if (!version) {
        const error = new Error("Version not found") as any;
        error.statusCode = 404;
        throw error;
    }

    if (version.is_active === false) {
        const error = new Error("Version is not active") as any;
        error.statusCode = 400;
        throw error;
    }

    const application = await getApplicationById(version.application_id);
    if (!application) {
        const error = new Error("Application not found") as any;
        error.statusCode = 404;
        throw error;
    }

    if (Number(application.student_id) !== Number(userId)) {
        const error = new Error("User is not authorized to access this version's records file") as any;
        error.statusCode = 403;
        throw error;
    }

    if (Number(application.current_state_id) !== STATES.MOBILITY_IN_PROGRESS) {
        const error = new Error("Application is not in the correct state to access the records file") as any;
        error.statusCode = 400;
        throw error;
    }

    const mapping = await getMappingByVersionId(version_id);
    if (!mapping) {
        const error = new Error("Mapping not found for the given version") as any;
        error.statusCode = 404;
        throw error;
    }

    const missingRecognizedExam = mapping.mappings.some(
        (m) => m.recognized_exam === null
    );
    if (missingRecognizedExam) {
        const error = new Error("Not all mappings have recognized exams") as any;
        error.statusCode = 400;
        throw error;
    }

    const newTransaction = await insertNewTransaction(
        Number(application.application_id),
        Number(application.current_state_id),
        STATES.GETTING_EXAM_SCORE,
        userId,
        "Generating records file"
    );

    const user = await getUserById(userId);
    const referent = await getUserById(Number(application.referent_id));
    const university = await getUniversityById(Number(application.host_institution_id));

    return {
        "user": user,
        "referent": referent,
        "mapping": mapping,
        "application": application,
        "university": university
    };
};

export const UploadTraqnscriptOfRecords = async (  //POST
    version_id: number,
    file: Express.Multer.File,
    user_id : number
   ) => {

       const infoApplicationVersion = await getApplicationVersionById(version_id);
       if (infoApplicationVersion === null) {
           const error = new Error("version_id not found") as any;
           error.statusCode = 404;
           throw error;
       }

       if (infoApplicationVersion.is_active === false) {
           const error = new Error("The version is not active. ") as any;
           error.statusCode = 400;
           throw error;
       }

       const document = await getDocumentByVersionAndType(version_id, "TRANSCRIPT_OF_RECORDS");
       if (document !== null) {
           const error = new Error("The Transcript of Records has already been uploaded. ") as any;
           error.statusCode = 400;
           throw error;
       }

       const application = await getApplicationById(infoApplicationVersion.application_id);
       if (application === null) {
           const error = new Error("Application not found") as any;
           error.statusCode = 404;
           throw error;
       }

       if (Number(application.student_id) !== Number(user_id)) {
           const error = new Error("User is not authorized to upload this Transcript of Records") as any;
           error.statusCode = 403;
           throw error;
       }

      if (Number(application.current_state_id) !== STATES.GETTING_EXAM_SCORE) {
           const error = new Error("The application is not in the correct state for uploading the Transcript of Records.") as any;
           error.statusCode = 409;
           throw error;  
       }

       const currentState = application.current_state_id;
       const newState = STATES.WAITING_EXAM_SCORE_APPROVAL_BY_REFERENT;
       const reason = "Transcript of Records uploaded";

       const relativeFilePath = `transcripts_of_records/${file.filename}`;

       const newTranscriptOfRecords = await insertLearningAgreement(
           version_id,
           file.fieldname,
           relativeFilePath,
           file.originalname,
           file.mimetype,
           file.size,
           infoApplicationVersion.application_id,
           user_id,
           currentState,
           newState,
           reason
       );

       return newTranscriptOfRecords;
};

export const getUploadedTranscriptRecordsFile = async (
    version_id: number,
    user_id: number
) => {
    const version = await getApplicationVersionById(version_id);
    if (!version) {
        const error = new Error("Version not found") as any;
        error.statusCode = 404;
        throw error;
    }

    const application = await getApplicationById(version.application_id);
    if (!application) {
        const error = new Error("Application not found") as any;
        error.statusCode = 404;
        throw error;
    }

    const user = await getUserById(user_id);
    if (!user) {
        const error = new Error("User not found") as any;
        error.statusCode = 404;
        throw error;
    }

    const isAuthorized =
        (user.role === "students" &&
            Number(application.student_id) === Number(user_id)) ||
        (user.role === "referents" &&
            Number(application.referent_id) === Number(user_id)) ||
        user.role === "staff";

    if (!isAuthorized) {
        const error = new Error("User is not authorized to access this Transcript of Records") as any;
        error.statusCode = 403;
        throw error;
    }

    if (![
        STATES.WAITING_EXAM_SCORE_APPROVAL_BY_REFERENT,
        STATES.WAITING_EXAM_SCORE_APPROVAL_BY_STAFF,
        STATES.CLOSED
    ].includes(Number(application.current_state_id))) {
        const error = new Error("Transcript of Records is not available in the current application state") as any;
        error.statusCode = 409;
        throw error;
    }

    const transcript = await getDocumentByVersionAndType(
        version_id,
        "TRANSCRIPT_OF_RECORDS"
    );
    if (!transcript) {
        const error = new Error("Transcript of Records not found") as any;
        error.statusCode = 404;
        throw error;
    }

    return getDocumentFileService(version_id, Number(transcript.document_id));
};

export const deleteTranscriptRecordsByIdService = async (
    version_id: number,
    document_id: number
) => {
    const document = await getDocumentByDocumentId(document_id);
    if (!document) {
        const error = new Error("Document not found") as any;
        error.statusCode = 404;
        throw error;
    }

    if (Number(document.version_id) !== Number(version_id)) {
        const error = new Error("Document does not belong to the specified version") as any;
        error.statusCode = 400;
        throw error;
    }

    if (document.document_type !== "TRANSCRIPT_OF_RECORDS") {
        const error = new Error("Document is not a Transcript of Records") as any;
        error.statusCode = 400;
        throw error;
    }

    const absolutePath = path.join(process.cwd(), "uploads", document.file_path);

    if (fs.existsSync(absolutePath)) fs.unlinkSync(absolutePath);
    const result = await deleteTranscriptRecordsById(version_id, document_id);
    return result;
}