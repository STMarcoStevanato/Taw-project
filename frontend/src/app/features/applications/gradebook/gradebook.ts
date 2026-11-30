import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, map, of, switchMap } from 'rxjs';

import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';

import { AuthService } from '../../auth/auth.service';
import { ApplicationService } from '../application.service';
import {
  Application,
  MappingCourse,
  RecordExamRequest
} from '../application.model';
import { normalizeApplicationState } from '../application-lifecycle';

interface GradebookMapping {
  mappingId: number;
  courses: MappingCourse[];
}

interface GradebookApplication {
  application: Application;
  mappings: GradebookMapping[];
}

@Component({
  selector: 'app-gradebook',
  imports: [
    FormsModule,
    ButtonModule,
    CardModule,
    MessageModule,
    ProgressSpinnerModule,
    TableModule,
    TagModule
  ],
  templateUrl: './gradebook.html',
  styleUrl: './gradebook.css'
})
export class Gradebook implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly applicationService = inject(ApplicationService);

  readonly applications = signal<GradebookApplication[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly scoreDrafts = signal<Record<number, number | null>>({});
  readonly dateDrafts = signal<Record<number, string>>({});
  readonly examErrors = signal<Record<number, string>>({});
  readonly savedMappingId = signal<number | null>(null);
  readonly submittingMappingId = signal<number | null>(null);

  ngOnInit(): void {
    const user = this.authService.currentUser();

    if (!user || user.role !== 'students') {
      this.errorMessage.set('Il libretto è disponibile solo per gli studenti.');
      this.loading.set(false);
      return;
    }

    this.applicationService.getStudentApplications(user.user_id).pipe(
      switchMap(response => {
        const applications = response.data.applications;

        if (!applications.length) {
          return of([]);
        }

        return forkJoin(applications.map(application => {
          const activeVersion = application.versions.find(version => version.is_active);
          const mappings = activeVersion?.mapping ?? [];

          if (!mappings.length) {
            return of({ application, mappings: [] });
          }

          return forkJoin(mappings.map(mapping =>
            this.applicationService.getMappingCourses(mapping.mapping_id).pipe(
              map(courseResponse => ({
                mappingId: Number(mapping.mapping_id),
                courses: courseResponse.data
              }))
            )
          )).pipe(
            map(mappingCourses => ({ application, mappings: mappingCourses }))
          );
        }));
      })
    ).subscribe({
      next: applications => {
        this.applications.set(applications);
        this.loading.set(false);
      },
      error: error => {
        this.errorMessage.set(
          error.error?.message ?? 'Impossibile caricare il libretto.'
        );
        this.loading.set(false);
      }
    });
  }

  canRecordExams(application: Application): boolean {
    return normalizeApplicationState(application.current_state.name) === 'mobility in progress';
  }

  getCourses(
    mapping: GradebookMapping,
    courseType: 'foreign' | 'cafoscari'
  ): MappingCourse[] {
    return mapping.courses.filter(course => course.course_type === courseType);
  }

  getRecordedExam(mapping: GradebookMapping): MappingCourse | null {
    return this.getCourses(mapping, 'foreign')
      .find(course => course.foreign_score != null) ?? null;
  }

  setScore(mappingId: number, score: number | null): void {
    this.scoreDrafts.update(drafts => ({ ...drafts, [mappingId]: score }));
  }

  scoreError(mappingId: number): string {
    const score = this.scoreDrafts()[mappingId];

    if (score == null) return '';
    if (!Number.isInteger(score)) return 'Il voto deve essere un numero intero.';
    if (score < 18 || score > 30) return 'Il voto deve essere compreso tra 18 e 30.';

    return '';
  }

  setExamDate(mappingId: number, date: string): void {
    this.dateDrafts.update(drafts => ({ ...drafts, [mappingId]: date }));
  }

  canSubmit(mapping: GradebookMapping, application: Application): boolean {
    const score = this.scoreDrafts()[mapping.mappingId];
    const date = this.dateDrafts()[mapping.mappingId];
    const arrivalDate = application.arrival_date?.slice(0, 10);

    return this.canRecordExams(application) &&
      !this.getRecordedExam(mapping) &&
      score != null &&
      Number.isInteger(score) &&
      score >= 18 &&
      score <= 30 &&
      !!date &&
      (!arrivalDate || date >= arrivalDate) &&
      this.submittingMappingId() !== mapping.mappingId;
  }

  formatDate(date: string | null | undefined): string {
    if (!date) return '—';

    return new Intl.DateTimeFormat('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Europe/Rome'
    }).format(new Date(date));
  }

  submitExam(entry: GradebookApplication, mapping: GradebookMapping): void {
    const score = this.scoreDrafts()[mapping.mappingId];
    const examDate = this.dateDrafts()[mapping.mappingId];

    if (!this.canSubmit(mapping, entry.application) || score == null || !examDate) {
      return;
    }

    const request: RecordExamRequest = {
      mapping_id: mapping.mappingId,
      exam_date: examDate,
      foreign_score: score
    };

    this.submittingMappingId.set(mapping.mappingId);
    this.examErrors.update(errors => ({ ...errors, [mapping.mappingId]: '' }));
    this.savedMappingId.set(null);

    this.applicationService.recordExam(request).subscribe({
      next: response => {
        this.applications.update(applications => applications.map(application =>
          application.application.application_id === entry.application.application_id
            ? {
                ...application,
                mappings: application.mappings.map(item =>
                  item.mappingId === mapping.mappingId
                    ? {
                        ...item,
                        courses: item.courses.map(course => ({
                          ...course,
                          foreign_score: response.data.foreign_score,
                          exam_date: response.data.exam_date
                        }))
                      }
                    : item
                )
              }
            : application
        ));
        this.savedMappingId.set(mapping.mappingId);
        this.submittingMappingId.set(null);
      },
      error: error => {
        this.examErrors.update(errors => ({
          ...errors,
          [mapping.mappingId]: error.error?.message ?? 'Impossibile registrare il voto.'
        }));
        this.submittingMappingId.set(null);
      }
    });
  }
}
