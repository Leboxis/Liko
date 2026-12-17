import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VideoPlayer } from '@/components/VideoPlayer';
import { isAppleNativeVideoSupported } from '@/lib/videoSupport';

describe('Apple native VideoPlayer & format support', () => {
  it('classifies Apple native vs unsupported video containers accurately', () => {
    expect(isAppleNativeVideoSupported('clip.mp4').supported).toBe(true);
    expect(isAppleNativeVideoSupported('iphone.MOV').supported).toBe(true);
    expect(isAppleNativeVideoSupported('stream.m3u8').supported).toBe(true);

    for (const bad of ['movie.mkv', 'old.avi', 'flash.flv', 'win.wmv', 'cam.ts', 'clip.ogv']) {
      const res = isAppleNativeVideoSupported(bad);
      expect(res.supported).toBe(false);
      expect(res.reason).toBeTruthy();
    }
  });

  it('renders native <video playsInline> without Apple controls and with custom Liko HUD for MP4', () => {
    const { container } = render(
      <VideoPlayer src="http://127.0.0.1:9999/media/1" title="vacances.mp4" />,
    );
    const video = container.querySelector('video');
    expect(video).toBeInTheDocument();
    expect(video?.hasAttribute('controls')).toBe(false);
    expect(screen.getByRole('button', { name: 'Lecture' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vitesse de lecture' })).toBeInTheDocument();
  });

  it('reports duration and dimensions once the media metadata is loaded', () => {
    const onMetadata = vi.fn();
    const { container } = render(
      <VideoPlayer
        src="http://127.0.0.1:9999/media/3"
        title="vacances.mp4"
        onMetadata={onMetadata}
      />,
    );
    const video = container.querySelector('video');
    expect(video).toBeInTheDocument();
    Object.defineProperty(video, 'duration', { configurable: true, value: 12.5 });
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 1920 });
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 1080 });

    fireEvent.loadedMetadata(video as HTMLVideoElement);

    expect(onMetadata).toHaveBeenCalledWith({ duration: 12.5, width: 1920, height: 1080 });
  });

  it('offers a retry when playback fails on a supported container', () => {
    const { container } = render(
      <VideoPlayer src="http://127.0.0.1:9999/media/4" title="clip.mp4" />,
    );
    const video = container.querySelector('video');
    expect(video).toBeInTheDocument();

    fireEvent.error(video as HTMLVideoElement);

    expect(screen.getByText('Lecture interrompue')).toBeInTheDocument();
    expect(screen.queryByText(/non natif iOS/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }));

    expect(container.querySelector('video')).toBeInTheDocument();
    expect(screen.queryByTestId('video-unsupported-fallback')).toBeNull();
  });

  it('shows clean fallback card for unsupported .mkv files', () => {
    const onDownload = vi.fn();
    const onExternal = vi.fn();
    render(
      <VideoPlayer
        src="http://127.0.0.1:9999/media/2"
        title="film.mkv"
        onDownload={onDownload}
        onOpenExternal={onExternal}
      />,
    );
    expect(screen.getByTestId('video-unsupported-fallback')).toBeInTheDocument();
    expect(screen.getByText(/Matroska/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /VLC/i })).toBeInTheDocument();
  });
});
