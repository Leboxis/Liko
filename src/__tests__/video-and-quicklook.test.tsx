import { render, screen } from '@testing-library/react';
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
