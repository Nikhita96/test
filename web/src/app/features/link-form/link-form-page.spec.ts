import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LinkFormPage } from './link-form-page';

describe('LinkFormPage', () => {
  let fixture: ComponentFixture<LinkFormPage>;
  let component: LinkFormPage;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LinkFormPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(LinkFormPage);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('defaults the owner to the current user', () => {
    expect(component.form.getRawValue().owner).toBe('Nikhita96');
  });

  it('blocks submission of an invalid slug without calling the API', () => {
    component.form.patchValue({ slug: 'Not A Slug', url: 'https://example.com' });
    component.submit();

    http.expectNone('/api/links');
    expect(component.messagesFor('slug').length).toBeGreaterThan(0);
  });

  it('rejects non-http destinations before the request is sent', () => {
    component.form.patchValue({ slug: 'docs', url: 'javascript:alert(1)' });
    component.form.markAllAsTouched();

    expect(component.messagesFor('url')).toContain('Only http and https destinations are allowed.');
  });

  it('previews the normalised slug as the user types', () => {
    component.form.controls.slug.setValue('  Design-System  ');
    expect(component.slugPreview()).toBe('design-system');
  });

  it('surfaces a taken slug against the slug field', () => {
    component.form.patchValue({ slug: 'oncall', url: 'https://example.com/oncall' });
    component.submit();

    http.expectOne('/api/links').flush(
      {
        error: { code: 'conflict', message: 'The slug "oncall" is already in use.' },
        requestId: 'req-1',
      },
      { status: 409, statusText: 'Conflict' },
    );

    expect(component.messagesFor('slug')[0]).toContain('already taken');
    expect(component.submitting()).toBe(false);
  });

  it('maps server validation errors onto the matching fields', () => {
    component.form.patchValue({ slug: 'api', url: 'https://example.com' });
    component.submit();

    http.expectOne('/api/links').flush(
      {
        error: {
          code: 'validation_failed',
          message: 'The request body is invalid.',
          details: { slug: ['That slug is reserved by the service.'] },
        },
        requestId: 'req-2',
      },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(component.messagesFor('slug')).toEqual(['That slug is reserved by the service.']);
  });
});
