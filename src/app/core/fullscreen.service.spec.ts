import { TestBed } from '@angular/core/testing';
import { FullscreenService } from './fullscreen.service';

describe('FullscreenService', () => {
  afterEach(() => {
    delete (document as { fullscreenEnabled?: boolean }).fullscreenEnabled;
    delete (document.documentElement as { requestFullscreen?: unknown }).requestFullscreen;
  });

  it('fordert den Vollbild nur an, wenn der Browser ihn unterstützt', async () => {
    const request = vi.fn().mockResolvedValue(undefined);
    document.documentElement.requestFullscreen = request;

    await TestBed.inject(FullscreenService).enter();
    expect(request).not.toHaveBeenCalled();
    TestBed.resetTestingModule();

    Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
    const service = TestBed.inject(FullscreenService);
    expect(service.supported).toBe(true);
    await service.enter();
    expect(request).toHaveBeenCalledWith({ navigationUI: 'hide' });
  });

  it('meldet einen abgelehnten Vollbild nicht als Fehler', async () => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
    document.documentElement.requestFullscreen = vi.fn().mockRejectedValue(new Error('denied'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(TestBed.inject(FullscreenService).enter()).resolves.toBeUndefined();
    warn.mockRestore();
  });
});
