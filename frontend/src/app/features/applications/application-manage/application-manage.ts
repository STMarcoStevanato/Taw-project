
import {
    Component,
    computed,
    inject,
    OnInit,
    signal,
} from '@angular/core';

import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { TagModule } from 'primeng/tag';
import { TabsModule } from 'primeng/tabs';
import { DividerModule } from 'primeng/divider';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { SelectModule } from 'primeng/select';
import { FileUploadModule, FileUploadHandlerEvent } from 'primeng/fileupload';
import { ProgressSpinnerModule } from 'primeng/progressspinner';

import { AuthService } from '../../auth/auth.service';
import { ApplicationService } from '../application.service';
import {
    Application,
    MappingCourse,
    UpdateMobilityDatesRequest
} from '../application.model';

import { forkJoin, map } from 'rxjs';

import { ApplicationEditMapping } from '../application-edit-mapping/application-edit-mapping';

import { ApplicationReview } from '../application-review/application-review';


import {
    getApplicationStateInfo,
    normalizeApplicationState
} from '../application-lifecycle';

@Component({
    selector: 'app-application-manage',
    imports: [
        ButtonModule,
        CardModule,
        DialogModule,
        TagModule,
        TabsModule,
        DividerModule,
        MessageModule,
        ProgressSpinnerModule,
        TableModule,
        SelectModule,
        FileUploadModule,
        FormsModule,
        ApplicationEditMapping,
        ApplicationReview
    ],
    templateUrl: './application-manage.html',
    styleUrl: './application-manage.css'
})
export class ApplicationManage implements OnInit {

    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);

    private readonly authService = inject(AuthService);
    private readonly applicationService = inject(ApplicationService);

    readonly application = signal<Application | null>(null);

    readonly loading = signal(true);
    readonly errorMessage = signal('');

    readonly reviewSuccess = signal('');
    readonly staffApprovalVisible = signal(false);
    readonly staffApprovalLoading = signal(false);
    readonly staffApprovalError = signal('');
    readonly arrivalDate = signal('');
    readonly departureDate = signal('');
    readonly mobilityDatesLoading = signal(false);
    readonly mobilityDatesError = signal('');
    readonly mobilityDatesSuccess = signal('');

    readonly activeTab = signal<string | number>('overview');

    readonly currentUser = this.authService.currentUser;

    readonly currentState = computed(() => {

        const application = this.application();

        return application
            ? normalizeApplicationState(application.current_state.name)
            : '';
    });

    readonly stateInfo = computed(() =>
        getApplicationStateInfo(this.currentState())
    );

    readonly isStudent = computed(() =>
        this.currentUser()?.role === 'students'
    );

    readonly isReferent = computed(() =>
        this.currentUser()?.role === 'referents'
    );

    readonly isStaff = computed(() =>
        this.currentUser()?.role === 'staff'
    );

    readonly requiresMyAction = computed(() => {

        const role = this.currentUser()?.role;

        return this.stateInfo().responsibleRole !== null
            && this.stateInfo().responsibleRole === role;
    });

    readonly canEnterMobilityDates = computed(() =>
        this.isStudent() &&
        this.currentState() === 'pre departure completed'
    );

    readonly canSubmitMobilityDates = computed(() =>
        !!this.arrivalDate() &&
        !!this.departureDate() &&
        this.arrivalDate() < this.departureDate() &&
        !this.mobilityDatesLoading()
    );

    readonly canUploadLearningAgreement = computed(() => {
        const state = this.currentState();
        const legacyUploadAllowed =
            state === 'awaiting changes approval' &&
            this.learningAgreementStatusVersionId() === this.selectedVersionId() &&
            !this.learningAgreementStatusLoading() &&
            !this.learningAgreementStatusError() &&
            !this.learningAgreementUploaded();

        return this.isStudent() &&
            this.isLatestVersionSelected() &&
            this.uploadedLearningAgreementVersionId() !== this.selectedVersionId() &&
            (
                state === 'created' ||
                state === 'awaiting learning agreement' ||
                legacyUploadAllowed
            );
    });

    readonly hasUploadedLearningAgreement = computed(() =>
        this.isStudent() &&
        this.currentState() === 'awaiting changes approval' &&
        this.learningAgreementStatusVersionId() === this.selectedVersionId() &&
        this.learningAgreementUploaded()
    );

    readonly mappingCourses = signal<Record<string, MappingCourse[]>>({});

    readonly mappingsLoading = signal(false);
    readonly mappingsError = signal('');
    readonly selectedVersionId = signal<number | null>(null);

    readonly downloadingLA = signal(false);
    readonly downloadingRecords = signal(false);
    readonly uploadingLA = signal(false);
    readonly uploadingTranscript = signal(false);

    readonly editDialogVisible = signal(false);

    readonly documentError = signal('');
    readonly documentSuccess = signal('');
    readonly uploadedLearningAgreementVersionId = signal<number | null>(null);
    readonly learningAgreementUploaded = signal(false);
    readonly learningAgreementStatusVersionId = signal<number | null>(null);
    readonly learningAgreementStatusLoading = signal(false);
    readonly learningAgreementStatusError = signal('');

    readonly versions = computed(() =>
        this.application()?.versions ?? []
    );

    readonly versionOptions = computed(() =>
        this.versions().map(version => ({
            label: `Versione ${version.version_number}${version.is_active ? ' - Attiva' : ''
                }`,
            value: Number(version.version_id)
        }))
    );

    readonly selectedVersion = computed(() =>
        this.versions().find(
            version =>
                Number(version.version_id) === this.selectedVersionId()
        ) ?? null
    );

    readonly canEditMapping = computed(() => {

        const version = this.selectedVersion();
    
        if (!this.isStudent()) return false;
    
        if (this.mappingsLoading() || this.mappingsError()) return false;
    
        if (this.currentState() === 'rejected by referent') {
            return true;
        }
    
        if (this.currentState() === 'mobility in progress') {
            return !!version && version.is_active;
        }
    
        return false;
    });

    readonly canEditApplicationDetails = computed(() =>
        this.isStudent() &&
        this.currentState() === 'rejected by referent'
    );

    readonly totalCafoscariCredits = computed(() =>
        this.calculateCredits('cafoscari')
    );

    readonly totalForeignCredits = computed(() =>
        this.calculateCredits('foreign')
    );

    private calculateCredits(
        courseType: 'cafoscari' | 'foreign'
    ): number {

        const courses = Object.values(this.mappingCourses())
            .flat()
            .filter(course => course.course_type === courseType);

        const uniqueCourses = new Map(
            courses.map(course => [
                String(course.university_courses_id),
                course
            ])
        );

        return Array.from(uniqueCourses.values()).reduce(
            (total, course) => total + Number(course.credits),
            0
        );
    }

    readonly isLatestVersionSelected = computed(() => {
        const versions = this.versions();
    
        const latestVersion = [...versions].sort(
            (a, b) =>
                Number(b.version_number) - Number(a.version_number)
        )[0];
    
        return !!latestVersion &&
            Number(latestVersion.version_id) === this.selectedVersionId();
    });

    readonly isLearningAgreementReviewState = computed(() => {

        return [
            'awaiting learning agreement approval by referent',
            'awaiting learning agreement',
            'awaiting changes approval',
            'awaiting la changes approval'
        ].includes(this.currentState());
    });

    readonly canReviewLearningAgreement = computed(() => {

        const selected = this.selectedVersion();
    
        const pending = this.pendingVersion();
    
        return this.isReferent() &&
            !!selected &&
            !!pending &&
            selected.version_id === pending.version_id &&
            !this.mappingsLoading() &&
            !this.mappingsError();
    });

    readonly canReviewTranscript = computed(() => {
        const selected = this.selectedVersion();

        return this.isReferent() &&
            this.currentState() === 'waiting exam score approval by referent' &&
            !!selected?.is_active &&
            !this.mappingsLoading() &&
            !this.mappingsError();
    });

    readonly canStaffApprove = computed(() => {
        const selected = this.selectedVersion();
        const isStaffApprovalState = [
            'awaiting learning agreement approval by staff',
            'waiting exam score approval by staff'
        ].includes(this.currentState());

        return this.isStaff() &&
            isStaffApprovalState &&
            !!selected?.is_active &&
            !this.staffApprovalLoading();
    });

    readonly allExamsRecorded = computed(() => {
        const version = this.selectedVersion();

        return !!version &&
            version.mapping.length > 0 &&
            version.mapping.every(mapping => {
                const foreignCourses = this.getMappingCourses(
                    mapping.mapping_id,
                    'foreign'
                );

                return foreignCourses.length > 0 &&
                    foreignCourses.every(course =>
                        course.foreign_score != null &&
                        !!course.exam_date
                    );
            });
    });

    readonly canGenerateRecordsFile = computed(() => {
        const version = this.selectedVersion();

        return this.isStudent() &&
            this.currentState() === 'mobility in progress' &&
            !!version?.is_active &&
            !this.mappingsLoading() &&
            !this.mappingsError() &&
            this.allExamsRecorded() &&
            !this.downloadingRecords();
    });

    readonly canUploadRecordsFile = computed(() =>
        this.isStudent() &&
        this.currentState() === 'getting exam score' &&
        !!this.selectedVersion()?.is_active &&
        !this.uploadingTranscript()
    );

    readonly canDownloadUploadedRecordsFile = computed(() => {
        const selected = this.selectedVersion();
        const state = this.currentState();
        const canReferentDownload =
            this.isReferent() &&
            state === 'waiting exam score approval by referent';
        const canStaffDownload =
            this.isStaff() &&
            [
                'waiting exam score approval by staff',
                'closed'
            ].includes(state);

        return !!selected?.is_active &&
            (canReferentDownload || canStaffDownload) &&
            !this.downloadingRecords();
    });

    readonly staffApprovalTitle = computed(() =>
        this.currentState() === 'waiting exam score approval by staff'
            ? 'Conferma l’approvazione del Transcript of Records?'
            : 'Conferma l’approvazione del Learning Agreement?'
    );

    readonly canDownloadLearningAgreement = computed(() => {

        return (
            this.isStudent() ||
            this.isReferent() ||
            this.isStaff()
        ) && !!this.selectedVersion();
    
    });

    readonly pendingVersion = computed(() => {

        if (!this.isLearningAgreementReviewState()) {
            return null;
        }
    
        const latestVersion = [...this.versions()].sort(
            (a, b) =>
                Number(b.version_number) -
                Number(a.version_number)
        )[0];
    
        return latestVersion && !latestVersion.is_active
            ? latestVersion
            : null;
    });

    readonly activeVersion = computed(() =>

        this.versions().find(
            version => version.is_active
        ) ?? null
    );

    ngOnInit(): void {

        this.loadApplication();
    }


    loadApplication(): void {

        const applicationId =
            this.route.snapshot.paramMap.get('applicationId');
    
        const user = this.currentUser();
    
        this.loading.set(true);
        this.errorMessage.set('');
    
        if (!applicationId || !user) {
    
            this.errorMessage.set(
                'Impossibile identificare l’Application.'
            );
    
            this.loading.set(false);
    
            return;
        }
    
        if (
            user.role !== 'students' &&
            user.role !== 'referents' &&
            user.role !== 'staff'
        ) {
    
            this.errorMessage.set(
                'Il recupero delle Application per questo ruolo non è ancora disponibile.'
            );
    
            this.loading.set(false);
    
            return;
        }
    
        const request$ = user.role === 'students'
            ? this.applicationService.getStudentApplications(user.user_id)
            : user.role === 'referents'
                ? this.applicationService.getReferentApplications(user.user_id)
                : this.applicationService.getStaffApplications();
    
        request$.subscribe({
    
            next: response => {
    
                const application =
                    response.data.applications.find(
                        item =>
                            String(item.application_id) === applicationId
                    );
    
                if (!application) {
    
                    this.application.set(null);
    
                    this.errorMessage.set(
                        'Application non trovata.'
                    );
    
                } else {
    
                    this.application.set(application);
                    this.arrivalDate.set(
                        this.toDateInputValue(application.arrival_date)
                    );
                    this.departureDate.set(
                        this.toDateInputValue(application.departure_date)
                    );
    
                    this.initializeVersion();
                }
    
                this.loading.set(false);
            },
    
            error: error => {
    
                this.errorMessage.set(
                    error.error?.message ??
                    'Impossibile caricare l’Application.'
                );
    
                this.loading.set(false);
            }
        });
    }


    goBack(): void {
        this.router.navigate([
            '/dashboard',
            'applications'
        ]);
    }


    openDocuments(): void {

        this.activeTab.set('documents');
    }

    openEditApplication(): void {
        this.editDialogVisible.set(true);
    }

    formatPeriod(period: string): string {

        switch (period) {

            case 'first_semester':
                return 'Primo semestre';

            case 'second_semester':
                return 'Secondo semestre';

            case 'full_year':
                return 'Intero anno';

            default:
                return period;
        }
    }


    formatDate(date: string | null | undefined): string {

        if (!date) {
            return 'Non ancora disponibile';
        }

        return new Intl.DateTimeFormat('it-IT', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            timeZone: 'Europe/Rome'
        }).format(new Date(date));
    }

    private toDateInputValue(date: string | null | undefined): string {
        return date ? date.slice(0, 10) : '';
    }


    formatRole(role: string | null): string {

        switch (role) {

            case 'students':
                return 'Studente';

            case 'referents':
                return 'Referente';

            case 'staff':
                return 'Overseas Office';

            default:
                return 'Nessuno';
        }
    }

    initializeVersion(): void {

        const versions = this.versions();
    
        const activeVersion = versions.find(
            version => version.is_active
        );
    
        const latestVersion = [...versions].sort(
            (a, b) =>
                Number(b.version_number) -
                Number(a.version_number)
        )[0];
    
        const version = this.isLearningAgreementReviewState()
    
            ? latestVersion
    
            : activeVersion ?? latestVersion;
    
        if (version) {
    
            this.selectVersion(
                Number(version.version_id)
            );
    
        } else {
    
            this.selectedVersionId.set(null);
            this.learningAgreementStatusVersionId.set(null);
            this.learningAgreementStatusLoading.set(false);
            this.learningAgreementUploaded.set(false);
            this.learningAgreementStatusError.set('');
    
            this.mappingCourses.set({});
        }
    }

    selectVersion(versionId: number): void {
        this.selectedVersionId.set(versionId);
        this.loadLearningAgreementStatus(versionId);
        this.loadMappings();
    }

    private loadLearningAgreementStatus(versionId: number): void {
        this.learningAgreementUploaded.set(false);
        this.learningAgreementStatusVersionId.set(null);
        this.learningAgreementStatusError.set('');

        if (
            !this.isStudent() ||
            this.currentState() !== 'awaiting changes approval'
        ) {
            this.learningAgreementStatusLoading.set(false);
            return;
        }

        this.learningAgreementStatusLoading.set(true);

        this.applicationService
            .getLearningAgreementUploadStatus(versionId)
            .subscribe({
                next: response => {
                    if (this.selectedVersionId() !== versionId) return;

                    this.learningAgreementUploaded.set(response.data.uploaded);
                    this.learningAgreementStatusVersionId.set(versionId);
                    this.learningAgreementStatusLoading.set(false);
                },
                error: () => {
                    if (this.selectedVersionId() !== versionId) return;

                    this.learningAgreementStatusError.set(
                        'Non è stato possibile controllare il documento. Aggiorna la pagina e riprova.'
                    );
                    this.learningAgreementStatusLoading.set(false);
                }
            });
    }

    loadMappings(): void {
        const version = this.selectedVersion();

        this.mappingCourses.set({});
        this.mappingsError.set('');
        this.mappingsLoading.set(false);

        if (!version || !version.mapping.length) {
            return;
        }

        this.mappingsLoading.set(true);

        const requests = version.mapping.map(mapping =>
            this.applicationService
                .getMappingCourses(mapping.mapping_id)
                .pipe(
                    map(response => ({
                        mappingId: String(mapping.mapping_id),
                        courses: response.data
                    }))
                )
        );

        forkJoin(requests).subscribe({
            next: results => {
                const courses: Record<string, MappingCourse[]> = {};

                for (const result of results) {
                    courses[result.mappingId] = result.courses;
                }

                this.mappingCourses.set(courses);
                this.mappingsLoading.set(false);
            },

            error: () => {
                this.mappingsError.set(
                    'Impossibile caricare i mapping.'
                );

                this.mappingsLoading.set(false);
            }
        });
    }

    getMappingCourses(
        mappingId: number | string,
        courseType: 'cafoscari' | 'foreign'
    ): MappingCourse[] {

        return (
            this.mappingCourses()[String(mappingId)] ?? []
        ).filter(course => course.course_type === courseType);
    }

    downloadLearningAgreement(): void {
        const version = this.selectedVersion();

        if (!version) {
            return;
        }

        this.downloadingLA.set(true);
        this.documentError.set('');

        this.applicationService
            .downloadLearningAgreement(version.version_id)
            .subscribe({

                next: blob => {
                    const url = URL.createObjectURL(blob);

                    const link = document.createElement('a');

                    link.href = url;
                    link.download =
                        `Learning_Agreement_v${version.version_id}.pdf`;

                    document.body.appendChild(link);
                    link.click();
                    link.remove();

                    setTimeout(() => URL.revokeObjectURL(url), 1000);

                    this.downloadingLA.set(false);
                },

                error: () => {
                    this.documentError.set(
                        'Impossibile scaricare il Learning Agreement.'
                    );

                    this.downloadingLA.set(false);
                }
            });
    }

    uploadLearningAgreement(event: FileUploadHandlerEvent): void {
        const version = this.selectedVersion();
        const file = event.files[0];

        if (
            !version ||
            !file ||
            !this.canUploadLearningAgreement()
        ) {
            return;
        }

        this.uploadingLA.set(true);
        this.documentError.set('');
        this.documentSuccess.set('');

        this.applicationService
            .uploadLearningAgreement(version.version_id, file)
            .subscribe({

                next: () => {
                    this.uploadingLA.set(false);
                    this.uploadedLearningAgreementVersionId.set(version.version_id);

                    this.documentSuccess.set(
                        'Learning Agreement caricato correttamente.'
                    );

                    this.loadApplication();
                },

                error: () => {
                    this.uploadingLA.set(false);

                    this.documentError.set(
                        'Impossibile caricare il Learning Agreement.'
                    );
                }
            });
    }

    openEditMapping(): void {
        if (this.canEditMapping()) {
            this.editDialogVisible.set(true);
        }
    }
    
    onApplicationUpdated(): void {
        this.editDialogVisible.set(false);
        this.loadApplication();
    }

    onApplicationReviewed(approved: boolean): void {
        const isTranscriptReview =
            this.currentState() === 'waiting exam score approval by referent';

        this.reviewSuccess.set(
            isTranscriptReview
                ? approved
                    ? 'Transcript of Records approvato dal referente.'
                    : 'Transcript of Records rifiutato dal referente.'
                : approved
                    ? 'Learning Agreement approvato correttamente.'
                    : 'Learning Agreement rifiutato correttamente.'
        );
        this.loadApplication();
    }

    saveMobilityDates(): void {
        const application = this.application();

        if (
            !application ||
            !this.canEnterMobilityDates() ||
            !this.canSubmitMobilityDates()
        ) {
            return;
        }

        const data: UpdateMobilityDatesRequest = {
            arrival_date: this.arrivalDate(),
            departure_date: this.departureDate()
        };

        this.mobilityDatesLoading.set(true);
        this.mobilityDatesError.set('');
        this.mobilityDatesSuccess.set('');

        this.applicationService
            .updateMobilityDates(application.application_id, data)
            .subscribe({
                next: () => {
                    this.mobilityDatesLoading.set(false);
                    this.mobilityDatesSuccess.set(
                        'Date della mobilità salvate correttamente.'
                    );
                    this.loadApplication();
                },
                error: error => {
                    this.mobilityDatesError.set(
                        error.error?.message ??
                        'Impossibile salvare le date della mobilità.'
                    );
                    this.mobilityDatesLoading.set(false);
                }
            });
    }

    approveAsStaff(): void {
        const application = this.application();
        const version = this.selectedVersion();

        if (!application || !version || !this.canStaffApprove()) {
            return;
        }

        this.staffApprovalLoading.set(true);
        this.staffApprovalError.set('');

        this.applicationService
            .staffApproval(
                application.application_id,
                version.version_id
            )
            .subscribe({
                next: () => {
                    this.staffApprovalVisible.set(false);
                    this.staffApprovalLoading.set(false);
                    this.reviewSuccess.set(
                        this.currentState() ===
                            'waiting exam score approval by staff'
                            ? 'Transcript of Records approvato correttamente.'
                            : 'Learning Agreement approvato correttamente.'
                    );
                    this.loadApplication();
                },
                error: error => {
                    this.staffApprovalError.set(
                        error.error?.message ??
                        'Impossibile completare l’approvazione staff.'
                    );
                    this.staffApprovalLoading.set(false);
                }
            });
    }

    downloadRecordsFile(): void {
        const version = this.selectedVersion();

        if (!version || !this.canGenerateRecordsFile()) {
            return;
        }

        this.downloadingRecords.set(true);
        this.documentError.set('');

        this.applicationService
            .downloadRecordsFile(version.version_id)
            .subscribe({
                next: blob => {
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');

                    link.href = url;
                    link.download =
                        `Transcript_of_Records_v${version.version_id}.pdf`;

                    document.body.appendChild(link);
                    link.click();
                    link.remove();

                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    this.downloadingRecords.set(false);
                    this.loadApplication();
                },
                error: error => {
                    this.documentError.set(
                        error.error?.message ??
                        'Impossibile scaricare il Transcript of Records.'
                    );
                    this.downloadingRecords.set(false);
                }
            });
    }

    uploadRecordsFile(event: FileUploadHandlerEvent): void {
        const version = this.selectedVersion();
        const file = event.files[0];

        if (!version || !file || !this.canUploadRecordsFile()) {
            return;
        }

        this.uploadingTranscript.set(true);
        this.documentError.set('');
        this.documentSuccess.set('');

        this.applicationService
            .uploadRecordsFile(version.version_id, file)
            .subscribe({
                next: () => {
                    this.uploadingTranscript.set(false);
                    this.documentSuccess.set(
                        'Transcript of Records caricato. In attesa della valutazione del referente.'
                    );
                    this.loadApplication();
                },
                error: error => {
                    this.uploadingTranscript.set(false);
                    this.documentError.set(
                        error.error?.message ??
                        'Impossibile caricare il Transcript of Records.'
                    );
                }
            });
    }

    downloadUploadedRecordsFile(): void {
        const version = this.selectedVersion();

        if (!version || !this.canDownloadUploadedRecordsFile()) {
            return;
        }

        this.downloadingRecords.set(true);
        this.documentError.set('');

        this.applicationService
            .downloadUploadedRecordsFile(version.version_id)
            .subscribe({
                next: blob => {
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');

                    link.href = url;
                    link.download =
                        `Transcript_of_Records_v${version.version_id}.pdf`;

                    document.body.appendChild(link);
                    link.click();
                    link.remove();

                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    this.downloadingRecords.set(false);
                },
                error: () => {
                    this.documentError.set(
                        'Impossibile scaricare il Transcript of Records caricato.'
                    );
                    this.downloadingRecords.set(false);
                }
            });
    }
}
