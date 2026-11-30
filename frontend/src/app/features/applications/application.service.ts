import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import {
  StudentApplicationsResponse,
  CreateApplicationRequest,
  ReferentsResponse,
  UniversitiesResponse,
  CoursesResponse,
  MappingCoursesResponse,
  UpdateApplicationRequest,
  UpdateMobilityDatesRequest,
  ReferentApplicationsResponse,
  ReferentApprovalRequest,
  RecordExamRequest,
  RecordExamResponse,
  LearningAgreementUploadStatusResponse
} from './application.model';


@Injectable({
  providedIn: 'root'
})
export class ApplicationService {
  private readonly http = inject(HttpClient);

  getStudentApplications(
    studentId: string
  ): Observable<StudentApplicationsResponse> {
    return this.http.get<StudentApplicationsResponse>(
      `/api/applications/student/${studentId}`
    );
  }

  createApplication(
    data: CreateApplicationRequest
  ): Observable<unknown> {
    return this.http.post(
      '/api/applications',
      data
    );
  }

  getReferents(): Observable<ReferentsResponse> {
    return this.http.get<ReferentsResponse>(
      '/api/referents'
    );
  }

  getUniversities(): Observable<UniversitiesResponse> {
    return this.http.get<UniversitiesResponse>(
      '/api/universities'
    );
  }
  
  getUniversityCourses(
    universityId: string
  ): Observable<CoursesResponse> {
    return this.http.get<CoursesResponse>(
      `/api/universities/${universityId}/courses`
    );
  }

  getMappingCourses(
    mappingId: number | string
  ): Observable<MappingCoursesResponse> {
    return this.http.get<MappingCoursesResponse>(
      `/api/exams/mapping/${mappingId}`
    );
  }

  recordExam(data: RecordExamRequest): Observable<RecordExamResponse> {
    return this.http.post<RecordExamResponse>(
      '/api/exams',
      data
    );
  }

  downloadLearningAgreement(versionId: number): Observable<Blob> {
    return this.http.get(
        `/api/versions/${versionId}/learning-agreement`,
        {
            responseType: 'blob'
        }
    );
  }

  downloadRecordsFile(versionId: number): Observable<Blob> {
    return this.http.get(
      `/api/versions/${versionId}/records-file`,
      {
        responseType: 'blob'
      }
    );
  }

  downloadUploadedRecordsFile(versionId: number): Observable<Blob> {
    return this.http.get(
      `/api/versions/${versionId}/records-file/uploaded`,
      {
        responseType: 'blob'
      }
    );
  }

  uploadRecordsFile(versionId: number, file: File): Observable<unknown> {
    const formData = new FormData();
    formData.append('TRANSCRIPT_OF_RECORDS', file);

    return this.http.post(
      `/api/versions/${versionId}/records-file`,
      formData
    );
  }

  uploadLearningAgreement(
    versionId: number,
    file: File
): Observable<unknown> {

    const formData = new FormData();

    formData.append('LEARNING_AGREEMENT', file);

    return this.http.post(
        `/api/versions/${versionId}/learning-agreement`,
        formData
    );
}

getLearningAgreementUploadStatus(
  versionId: number
): Observable<LearningAgreementUploadStatusResponse> {
  return this.http.get<LearningAgreementUploadStatusResponse>(
    `/api/versions/${versionId}/learning-agreement/status`
  );
}

updateApplication(
  applicationId: number | string,
  data: UpdateApplicationRequest
): Observable<unknown> {

  return this.http.put(
      `/api/applications/${applicationId}`,
      data
  );
}

updateMobilityDates(
  applicationId: number | string,
  data: UpdateMobilityDatesRequest
): Observable<unknown> {
  return this.http.patch(
    `/api/applications/${applicationId}/mobility-dates`,
    data
  );
}

getReferentApplications(
  referentId: number | string
): Observable<ReferentApplicationsResponse> {

  return this.http.get<ReferentApplicationsResponse>(
      `/api/applications/referent/${referentId}`
  );
}

referentApproval(
  applicationId: number | string,
  versionId: number | string,
  data: ReferentApprovalRequest
): Observable<unknown> {

  return this.http.post(
      `/api/applications/${applicationId}/version/${versionId}/referent-approval`,
      data
  );
}

getStaffApplications(): Observable<StudentApplicationsResponse> {
  return this.http.get<StudentApplicationsResponse>(
    '/api/applications'
  );
}

staffApproval(
  applicationId: number | string,
  versionId: number | string
): Observable<unknown> {
  return this.http.post(
    `/api/applications/${applicationId}/version/${versionId}/staff-approval`,
    {}
  );
}

}