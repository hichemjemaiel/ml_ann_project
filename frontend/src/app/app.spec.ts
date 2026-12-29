import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should show the CancerStalker brand, the MEDAI credit and four navigation tabs', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('CancerStalker');
    expect(el.textContent).toContain('MEDAI');
    expect(el.querySelector('h1')?.textContent).toContain('See the cancer.');
    const nav = Array.from(el.querySelectorAll('nav button')).map((b) => b.textContent?.trim());
    expect(nav.length).toBe(4);
    expect(nav[0]).toContain('Home');
    expect(nav[1]).toContain('Live Analysis');
    expect(nav[2]).toContain('Model Comparison');
    expect(nav[3]).toContain('About');
  });
});
