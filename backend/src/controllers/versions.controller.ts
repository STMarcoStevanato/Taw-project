import { Request, Response, NextFunction } from "express";
import { UploadLearningAgreement, getDocumentLearningAgreement, getDocumentRecordsFile, getDocumentFileService, getLearningAgreementUploadStatus, getUploadedTranscriptRecordsFile, UploadTraqnscriptOfRecords, deleteTranscriptRecordsByIdService } from "../services/document.service";
import { generateRecordsFile, generateLearningAgreement } from "../services/pdfService";

export const uploadLearningAgreement = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const versionId = Number(req.params.versionId);
        const file = req.file!; 
        const userId = (req as any).user?.user_id;

        const newLearningAgreement = await UploadLearningAgreement(versionId, file, userId);

        return res.status(201).json({
            status: "success",
            data: newLearningAgreement,
        });
    } catch (err) {
        next(err);
    }
};

export const getLearningAgreementUploadStatusController = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const versionId = Number(req.params.versionId);
        const userId = (req as any).user?.user_id;
        const result = await getLearningAgreementUploadStatus(versionId, userId);

        return res.status(200).json({
            status: "success",
            data: result,
        });
    } catch (err) {
        next(err);
    }
};

export const getDocumentById = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const versionId = Number(req.params.versionId);
        const documentId = Number(req.params.documentId);
        const download = req.query.download === "true";

        const fileData = await getDocumentFileService(versionId, documentId);
        
        res.setHeader("Content-Type", fileData.mime_type);

        const dispositionType = download ? "attachment" : "inline";
        res.setHeader(
            "Content-Disposition",
            `${dispositionType}; filename="${fileData.original_name}"`
        );

        return res.sendFile(fileData.absolutePath);
    } catch (err) {
        next(err);
    }
};

export const getLearningAgreement = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const versionId = Number(req.params.versionId);
        const userId = (req as any).user?.user_id;

        const result = await getDocumentLearningAgreement(
            versionId,
            userId
        );

        const doc = generateLearningAgreement(result);
        res.setHeader("Content-Type", "application/pdf");

        res.setHeader(
            "Content-Disposition",
            `attachment; filename=Learning_Agreement_v${versionId}.pdf`
        );

        doc.on("error", (err) => {
            next(err);
        });
        doc.pipe(res);

        doc.end();

    } catch (err) {
        next(err);
    }
};

export const getRecordsFile = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const versionId = Number(req.params.versionId);
        const userId = (req as any).user?.user_id;

        const result = await getDocumentRecordsFile(versionId, userId);

        // Set the HTTP headers to always force the PDF to download
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename=Transcript_of_Records_v${versionId}.pdf`
        );

        // Generate the PDF and send the stream
        const doc = generateRecordsFile(result);
        doc.pipe(res);

    } catch (err) {
        next(err);
    }
};

export const getUploadedRecordsFile = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const versionId = Number(req.params.versionId);
        const userId = Number((req as any).user?.user_id);
        const fileData = await getUploadedTranscriptRecordsFile(versionId, userId);

        res.setHeader("Content-Type", fileData.mime_type);
        res.setHeader(
            "Content-Disposition",
            'attachment; filename="Transcript_of_Records.pdf"'
        );

        return res.sendFile(fileData.absolutePath);
    } catch (err) {
        next(err);
    }
};

export const uploadRecordsFile = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const versionId = Number(req.params.versionId);
        const file = req.file!; 
        const userId = (req as any).user?.user_id;

        const newRecordsFile = await UploadTraqnscriptOfRecords(versionId, file, userId);

        return res.status(201).json({
            status: "success",
            data: newRecordsFile,
        });
    } catch (err) {
        next(err);
    }
};

export const deleteTranscriptRecordsById = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const versionId = Number(req.params.versionId);
        const documentId = Number(req.params.documentId);

        await deleteTranscriptRecordsByIdService(versionId, documentId);

        return res.status(204).json({
            status: "success",
            message: `Document with ID ${documentId} deleted successfully.`,
        });
    } catch (err) {
        next(err);
    }
}