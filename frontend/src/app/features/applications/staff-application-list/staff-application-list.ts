import {
    Component,
    computed,
    inject,
    OnInit,
    signal
} from '@angular/core';

import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { CardModule } from 'primeng/card';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';

import { AuthService } from '../../auth/auth.service';

import { ApplicationService } from '../application.service';
import { Application } from '../application.model';

import { getApplicationStateInfo } from '../application-lifecycle';

type StaffApplicationFilter = 'all' | 'learning-agreement' | 'transcript';

@Component({
    selector: 'app-staff-application-list',
    imports: [
        FormsModule,
        CardModule,
        TableModule,
        TagModule,
        ButtonModule,
        SelectModule,
        InputTextModule,
        MessageModule,
        ProgressSpinnerModule
    ],
    templateUrl: './staff-application-list.html',
    styleUrl: './staff-application-list.css'
})
export class StaffApplicationList implements OnInit {
    private readonly authService = inject(AuthService);
    private readonly applicationService = inject(ApplicationService);
    private readonly router = inject(Router);

    readonly applications = signal<Application[]>([]);
    readonly loading = signal(true);
    readonly errorMessage = signal('');
    readonly searchTerm = signal('');
    readonly selectedFilter = signal<StaffApplicationFilter>('all');

    readonly filterOptions = [
        { label: 'Tutte le Application', value: 'all' },
        { label: 'Learning Agreement', value: 'learning-agreement' },
        { label: 'Transcript of Records', value: 'transcript' }
    ];

    readonly totalApplications = computed(() => this.applications().length);

    readonly pendingLearningAgreements = computed(() =>
        this.applications().filter(application => this.isLearningAgreement(application)).length
    );

    readonly pendingTranscripts = computed(() =>
        this.applications().filter(application => this.isTranscript(application)).length
    );

    readonly filteredApplications = computed(() => {
        const filter = this.selectedFilter();
        const search = this.searchTerm().trim().toLowerCase();

        return this.applications().filter(application => {
            const matchesFilter = filter === 'all' ||
                (filter === 'learning-agreement' &&
                    this.isLearningAgreement(application)) ||
                (filter === 'transcript' && this.isTranscript(application));

            const searchableText = [
                application.application_id,
                application.student?.name,
                application.student?.lastname,
                application.student?.email,
                application.host_institution.name,
                application.host_institution.city,
                application.host_institution.country_name,
                application.academic_year
            ].join(' ').toLowerCase();

            return matchesFilter && searchableText.includes(search);
        });
    });

    ngOnInit(): void {
        this.loadApplications();
    }

    loadApplications(): void {
        const user = this.authService.currentUser();

        this.loading.set(true);
        this.errorMessage.set('');

        if (!user || user.role !== 'staff') {
            this.errorMessage.set('Accesso non autorizzato.');
            this.loading.set(false);
            return;
        }

        this.applicationService.getStaffApplications().subscribe({
            next: response => {
                this.applications.set(
                    response.data.applications.filter(application =>
                        [9, 12].includes(
                            Number(application.current_state.current_state_id)
                        )
                    )
                );
                this.loading.set(false);
            },
            error: () => {
                this.errorMessage.set(
                    'Impossibile caricare le Application.'
                );
                this.loading.set(false);
            }
        });
    }

    private isLearningAgreement(application: Application): boolean {
        return Number(application.current_state.current_state_id) === 9;
    }

    private isTranscript(application: Application): boolean {
        return Number(application.current_state.current_state_id) === 12;
    }

    getStateLabel(application: Application): string {
        switch (Number(application.current_state.current_state_id)) {
            case 9:
                return 'Learning Agreement da verificare';
            case 12:
                return 'Transcript of Records da approvare';
            default:
                return application.current_state.name;
        }
    }

    getStateSeverity(application: Application) {
        return getApplicationStateInfo(
            application.current_state.name
        ).severity;
    }

    formatPeriod(period: Application['expected_mobility_period']): string {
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

    setFilter(filter: StaffApplicationFilter): void {
        this.selectedFilter.set(filter);
    }

    manageApplication(application: Application): void {
        this.router.navigate([
            '/dashboard',
            'applications',
            application.application_id,
            'manage'
        ]);
    }
}
