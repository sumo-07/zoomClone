"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface UseMediaStreamOptions {
  initialMuted?: boolean;
  initialCameraOff?: boolean;
  autoStart?: boolean;
}

export interface UseMediaStreamReturn {
  stream: MediaStream | null;
  cameraStream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  isLoading: boolean;
  permissionError: string | null;
  hasAudioTrack: boolean;
  hasVideoTrack: boolean;
  audioInputDevices: MediaDeviceInfo[];
  videoInputDevices: MediaDeviceInfo[];
  selectedAudioDeviceId: string;
  selectedVideoDeviceId: string;
  toggleMic: () => boolean;
  toggleCamera: () => boolean;
  setCameraOff: (off: boolean) => void;
  enableMicrophone: () => Promise<boolean>;
  enableCamera: () => Promise<boolean>;
  selectAudioInput: (deviceId: string) => Promise<boolean>;
  selectVideoInput: (deviceId: string) => Promise<boolean>;
  selectVideoDevice: (deviceId: string) => Promise<boolean>;
  flipCamera: () => Promise<boolean>;
  refreshInputDevices: () => Promise<void>;
  setMutedState: (muted: boolean) => void;
  startScreenShare: (onTrackReplaced?: (track: MediaStreamTrack | null) => void) => Promise<boolean>;
  stopScreenShare: (onTrackReplaced?: (track: MediaStreamTrack | null) => void) => void;
  stopAllTracks: () => void;
  retryMedia: () => Promise<boolean>;
  ensureLiveMedia: (wantAudio: boolean, wantVideo: boolean) => Promise<boolean>;
}

const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

const CAMERA_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30 },
};

export function useMediaStream(options: UseMediaStreamOptions = {}): UseMediaStreamReturn {
  const {
    initialMuted = false,
    initialCameraOff = false,
    autoStart = true,
  } = options;

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(initialMuted);
  const [isCameraOff, setIsCameraOff] = useState(initialCameraOff);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isLoading, setIsLoading] = useState(autoStart);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [hasAudioTrack, setHasAudioTrack] = useState(false);
  const [hasVideoTrack, setHasVideoTrack] = useState(false);
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoInputDevices, setVideoInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState("");
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState("");

  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const isMutedRef = useRef(initialMuted);
  const isCameraOffRef = useRef(initialCameraOff);
  const facingModeRef = useRef<"user" | "environment">("user");
  const isSwitchingVideoRef = useRef(false);
  const onScreenEndedCbRef = useRef<((track: MediaStreamTrack | null) => void) | undefined>(undefined);

  const refreshInputDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioInputDevices(devices.filter((device) => device.kind === "audioinput"));
      setVideoInputDevices(devices.filter((device) => device.kind === "videoinput"));
    } catch {
      // Device labels and lists are optional when the browser denies enumeration.
    }
  }, []);

  const syncTrackPresence = useCallback((media: MediaStream | null) => {
    const liveAudio = Boolean(media?.getAudioTracks().some((t) => t.readyState === "live"));
    const liveVideo = Boolean(media?.getVideoTracks().some((t) => t.readyState === "live"));
    setHasAudioTrack(liveAudio);
    setHasVideoTrack(liveVideo);
    if (!liveVideo) {
      isCameraOffRef.current = true;
      setIsCameraOff(true);
    }
  }, []);

  const attachEndedListeners = useCallback((media: MediaStream) => {
    media.getTracks().forEach((track) => {
      track.addEventListener(
        "ended",
        () => {
          if (track.kind === "video" && isSwitchingVideoRef.current) return;
          syncTrackPresence(cameraStreamRef.current);
        },
        { once: true }
      );
    });
  }, [syncTrackPresence]);

  const stopAllTracks = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    screenStreamRef.current = null;
    setStream(null);
    setIsScreenSharing(false);
    setHasAudioTrack(false);
    setHasVideoTrack(false);
  }, []);

  const requestMedia = useCallback(async (isCancelled?: () => boolean): Promise<boolean> => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      if (!isCancelled?.()) {
        setPermissionError("Camera and microphone are not supported in this browser.");
        setIsLoading(false);
      }
      return false;
    }

    setIsLoading(true);
    setPermissionError(null);

    try {
      let media: MediaStream;
      try {
        media = await navigator.mediaDevices.getUserMedia({
          audio: AUDIO_CONSTRAINTS,
          video: { ...CAMERA_VIDEO_CONSTRAINTS, facingMode: "user" },
        });
      } catch (primaryErr) {
        const primaryName = primaryErr instanceof DOMException ? primaryErr.name : "";
        if (primaryName === "NotAllowedError" || primaryName === "PermissionDeniedError") {
          throw primaryErr;
        }
        try {
          // Fallback to relaxed camera constraints before dropping video
          media = await navigator.mediaDevices.getUserMedia({
            audio: AUDIO_CONSTRAINTS,
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
          });
        } catch {
          try {
            // Fallback to audio-only if camera is unavailable or denied
            media = await navigator.mediaDevices.getUserMedia({
              audio: AUDIO_CONSTRAINTS,
              video: false,
            });
          } catch {
            media = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          }
        }
      }

      if (isCancelled?.()) {
        media.getTracks().forEach((t) => t.stop());
        return false;
      }

      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());

      const audioTracks = media.getAudioTracks();
      const videoTracks = media.getVideoTracks();

      audioTracks.forEach((t) => {
        t.enabled = !isMutedRef.current;
      });
      videoTracks.forEach((t) => {
        t.enabled = !isCameraOffRef.current;
        t.contentHint = "motion";
      });

      cameraStreamRef.current = media;
      attachEndedListeners(media);
      const liveAudioTracks = audioTracks.filter((t) => t.readyState === "live");
      const liveVideoTracks = videoTracks.filter((t) => t.readyState === "live");
      setHasAudioTrack(liveAudioTracks.length > 0);
      setHasVideoTrack(liveVideoTracks.length > 0);
      setSelectedAudioDeviceId(audioTracks[0]?.getSettings().deviceId ?? "");
      setSelectedVideoDeviceId(videoTracks[0]?.getSettings().deviceId ?? "");
      const initialFacing = videoTracks[0]?.getSettings().facingMode;
      if (initialFacing === "user" || initialFacing === "environment") {
        facingModeRef.current = initialFacing;
      }
      if (liveVideoTracks.length === 0) {
        isCameraOffRef.current = true;
        setIsCameraOff(true);
      }
      setStream(media);
      void refreshInputDevices();
      return true;
    } catch (err) {
      if (!isCancelled?.()) {
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setPermissionError("Camera/microphone permission denied. You can still join without media.");
        } else {
          setPermissionError("Could not access camera or microphone.");
        }
        isMutedRef.current = true;
        isCameraOffRef.current = true;
        setIsMuted(true);
        setIsCameraOff(true);
      }
      return false;
    } finally {
      if (!isCancelled?.()) {
        setIsLoading(false);
      }
    }
  }, [attachEndedListeners, refreshInputDevices]);

  const retryMedia = useCallback(async (): Promise<boolean> => {
    return requestMedia();
  }, [requestMedia]);

  const ensureLiveMedia = useCallback(async (wantAudio: boolean, wantVideo: boolean): Promise<boolean> => {
    const current = cameraStreamRef.current;
    const liveAudio = Boolean(current?.getAudioTracks().some((t) => t.readyState === "live"));
    const liveVideo = Boolean(current?.getVideoTracks().some((t) => t.readyState === "live"));
    if ((!wantAudio || liveAudio) && (!wantVideo || liveVideo)) {
      return true;
    }
    if (wantAudio) {
      isMutedRef.current = false;
      setIsMuted(false);
    }
    if (wantVideo) {
      isCameraOffRef.current = false;
      setIsCameraOff(false);
    }
    const acquired = await requestMedia();
    if (!acquired) return false;
    const next = cameraStreamRef.current;
    const hasAudio = Boolean(next?.getAudioTracks().some((t) => t.readyState === "live"));
    const hasVideo = Boolean(next?.getVideoTracks().some((t) => t.readyState === "live"));
    return (!wantAudio || hasAudio) && (!wantVideo || hasVideo);
  }, [requestMedia]);

  useEffect(() => {
    let cancelled = false;
    if (autoStart) {
      void requestMedia(() => cancelled);
    } else {
      setIsLoading(false);
    }

    return () => {
      cancelled = true;
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
      screenStreamRef.current = null;
    };
  }, [autoStart, requestMedia]);

  useEffect(() => {
    const devices = navigator.mediaDevices;
    if (!devices?.addEventListener) return;
    const refresh = () => void refreshInputDevices();
    devices.addEventListener("devicechange", refresh);
    return () => devices.removeEventListener("devicechange", refresh);
  }, [refreshInputDevices]);

  const setMutedState = useCallback((muted: boolean) => {
    isMutedRef.current = muted;
    setIsMuted(muted);
    cameraStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }, []);

  const toggleMic = useCallback((): boolean => {
    const nextMuted = !isMutedRef.current;
    setMutedState(nextMuted);
    return nextMuted;
  }, [setMutedState]);

  const toggleCamera = useCallback((): boolean => {
    const nextOff = !isCameraOffRef.current;
    isCameraOffRef.current = nextOff;
    setIsCameraOff(nextOff);
    cameraStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    return nextOff;
  }, []);

  const setCameraOff = useCallback((off: boolean) => {
    isCameraOffRef.current = off;
    setIsCameraOff(off);
    cameraStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = !off;
    });
  }, []);

  const enableMicrophone = useCallback(async (): Promise<boolean> => {
    const hasLiveAudio = Boolean(
      cameraStreamRef.current?.getAudioTracks().some((t) => t.readyState === "live")
    );
    if (!hasLiveAudio) {
      const acquired = await requestMedia();
      if (
        !acquired ||
        !cameraStreamRef.current?.getAudioTracks().some((t) => t.readyState === "live")
      ) {
        return false;
      }
    }
    if (isMutedRef.current) setMutedState(false);
    return true;
  }, [requestMedia, setMutedState]);

  const enableCamera = useCallback(async (): Promise<boolean> => {
    const hasLiveVideo = Boolean(
      cameraStreamRef.current?.getVideoTracks().some((t) => t.readyState === "live")
    );
    if (!hasLiveVideo) {
      const acquired = await requestMedia();
      if (
        !acquired ||
        !cameraStreamRef.current?.getVideoTracks().some((t) => t.readyState === "live")
      ) {
        return false;
      }
    }
    if (isCameraOffRef.current) setCameraOff(false);
    return true;
  }, [requestMedia, setCameraOff]);

  const applyReplacementTrack = useCallback((
    kind: "audio" | "video",
    replacement: MediaStreamTrack,
    replacementStream: MediaStream,
    fallbackDeviceId = ""
  ) => {
    replacement.enabled = kind === "audio" ? !isMutedRef.current : !isCameraOffRef.current;
    if (kind === "video") {
      isSwitchingVideoRef.current = false;
      replacement.contentHint = "motion";
    }
    const currentCamera = cameraStreamRef.current;
    const oldTracks = currentCamera?.getTracks().filter((track) => track.kind === kind) ?? [];
    const updatedCamera = new MediaStream();
    currentCamera?.getTracks().filter((track) => track.kind !== kind).forEach((track) => updatedCamera.addTrack(track));
    updatedCamera.addTrack(replacement);
    cameraStreamRef.current = updatedCamera;
    attachEndedListeners(updatedCamera);
    oldTracks.forEach((track) => track.stop());
    replacementStream.getTracks().filter((track) => track !== replacement).forEach((track) => track.stop());

    if (screenStreamRef.current) {
      const combined = new MediaStream();
      updatedCamera.getAudioTracks().forEach((track) => combined.addTrack(track));
      screenStreamRef.current.getVideoTracks().forEach((track) => combined.addTrack(track));
      setStream(combined);
    } else {
      setStream(updatedCamera);
    }

    if (kind === "audio") {
      setHasAudioTrack(true);
      setSelectedAudioDeviceId(replacement.getSettings().deviceId ?? fallbackDeviceId);
    } else {
      setHasVideoTrack(true);
      const settings = replacement.getSettings();
      setSelectedVideoDeviceId(settings.deviceId ?? fallbackDeviceId);
      if (settings.facingMode === "user" || settings.facingMode === "environment") {
        facingModeRef.current = settings.facingMode;
      }
    }
    setPermissionError(null);
    void refreshInputDevices();
  }, [attachEndedListeners, refreshInputDevices]);

  const acquireVideoStreamWithFallback = useCallback(async (
    primaryConstraints: MediaTrackConstraints | boolean,
    fallbackConstraints?: MediaTrackConstraints | boolean
  ): Promise<MediaStream> => {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: false, video: primaryConstraints });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (fallbackConstraints !== undefined && name !== "NotAllowedError" && name !== "PermissionDeniedError") {
        try {
          return await navigator.mediaDevices.getUserMedia({ audio: false, video: fallbackConstraints });
        } catch (fallbackErr) {
          const fallbackName = fallbackErr instanceof DOMException ? fallbackErr.name : "";
          if (fallbackName === "NotReadableError" || fallbackName === "AbortError") {
            // Mobile camera HALs often allow only one active camera sensor at a time.
            isSwitchingVideoRef.current = true;
            cameraStreamRef.current?.getVideoTracks().forEach((track) => track.stop());
            try {
              return await navigator.mediaDevices.getUserMedia({ audio: false, video: fallbackConstraints });
            } catch (retryErr) {
              isSwitchingVideoRef.current = false;
              syncTrackPresence(cameraStreamRef.current);
              throw retryErr;
            }
          }
          throw fallbackErr;
        }
      }
      if (name === "NotReadableError" || name === "AbortError") {
        isSwitchingVideoRef.current = true;
        cameraStreamRef.current?.getVideoTracks().forEach((track) => track.stop());
        try {
          return await navigator.mediaDevices.getUserMedia({ audio: false, video: primaryConstraints });
        } catch (retryErr) {
          isSwitchingVideoRef.current = false;
          syncTrackPresence(cameraStreamRef.current);
          throw retryErr;
        }
      }
      throw err;
    }
  }, [syncTrackPresence]);

  const selectInputDevice = useCallback(async (kind: "audio" | "video", deviceId: string): Promise<boolean> => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return false;
    let replacementStream: MediaStream | null = null;
    isSwitchingVideoRef.current = true;
    cameraStreamRef.current?.getVideoTracks().forEach((track) => track.stop());
    try {
      if (kind === "audio") {
        const audio: MediaTrackConstraints = deviceId
          ? { deviceId: { exact: deviceId }, ...AUDIO_CONSTRAINTS }
          : AUDIO_CONSTRAINTS;
        try {
          replacementStream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
        } catch (err) {
          const name = err instanceof DOMException ? err.name : "";
          if (name === "NotAllowedError" || name === "PermissionDeniedError") {
            throw err;
          }
          const fallbackAudio: MediaTrackConstraints | boolean = deviceId
            ? { deviceId: { exact: deviceId } }
            : true;
          replacementStream = await navigator.mediaDevices.getUserMedia({ audio: fallbackAudio, video: false });
        }
      } else {
        isSwitchingVideoRef.current = true;
        // Release the active camera sensor before opening another lens on mobile HALs.
        cameraStreamRef.current?.getVideoTracks().forEach((track) => track.stop());
        const primaryVideo: MediaTrackConstraints | boolean = deviceId
          ? { deviceId: { exact: deviceId }, ...CAMERA_VIDEO_CONSTRAINTS }
          : { ...CAMERA_VIDEO_CONSTRAINTS, facingMode: facingModeRef.current };
        const fallbackVideo: MediaTrackConstraints | boolean = deviceId
          ? { deviceId: { exact: deviceId } }
          : true;
        replacementStream = await acquireVideoStreamWithFallback(primaryVideo, fallbackVideo);
      }
      const replacement = kind === "audio"
        ? replacementStream.getAudioTracks()[0]
        : replacementStream.getVideoTracks()[0];
      if (!replacement) {
        replacementStream.getTracks().forEach((track) => track.stop());
        return false;
      }

      applyReplacementTrack(kind, replacement, replacementStream, deviceId);
      return true;
    } catch {
      replacementStream?.getTracks().forEach((track) => track.stop());
      if (kind === "video") {
        isSwitchingVideoRef.current = false;
        syncTrackPresence(cameraStreamRef.current);
      }
      setPermissionError(kind === "audio" ? "Could not switch to that microphone." : "Could not switch to that camera.");
      return false;
    }
  }, [acquireVideoStreamWithFallback, applyReplacementTrack, syncTrackPresence]);

  const selectAudioInput = useCallback((deviceId: string) => selectInputDevice("audio", deviceId), [selectInputDevice]);
  const selectVideoInput = useCallback((deviceId: string) => selectInputDevice("video", deviceId), [selectInputDevice]);

  const flipCamera = useCallback(async (): Promise<boolean> => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return false;
    const activeFacing = cameraStreamRef.current?.getVideoTracks()[0]?.getSettings().facingMode;
    const currentFacing = activeFacing === "user" || activeFacing === "environment"
      ? activeFacing
      : facingModeRef.current;
    const nextFacing: "user" | "environment" = currentFacing === "environment" ? "user" : "environment";

    let replacementStream: MediaStream | null = null;
    isSwitchingVideoRef.current = true;
    cameraStreamRef.current?.getVideoTracks().forEach((track) => track.stop());
    try {
      replacementStream = await acquireVideoStreamWithFallback(
        { facingMode: { exact: nextFacing }, ...CAMERA_VIDEO_CONSTRAINTS },
        { facingMode: { exact: nextFacing } }
      );
      const replacement = replacementStream.getVideoTracks()[0];
      if (!replacement) {
        replacementStream.getTracks().forEach((track) => track.stop());
        return false;
      }
      facingModeRef.current = nextFacing;
      applyReplacementTrack("video", replacement, replacementStream);
      return true;
    } catch {
      replacementStream?.getTracks().forEach((track) => track.stop());
      if (videoInputDevices.length > 1) {
        const currentIndex = videoInputDevices.findIndex((d) => d.deviceId === selectedVideoDeviceId);
        const nextDevice = videoInputDevices[(currentIndex + 1) % videoInputDevices.length];
        if (nextDevice?.deviceId) {
          return selectInputDevice("video", nextDevice.deviceId);
        }
      }
      try {
        replacementStream = await acquireVideoStreamWithFallback({ facingMode: nextFacing });
        const replacement = replacementStream.getVideoTracks()[0];
        if (!replacement) {
          replacementStream.getTracks().forEach((track) => track.stop());
          return false;
        }
        facingModeRef.current = nextFacing;
        applyReplacementTrack("video", replacement, replacementStream);
        return true;
      } catch {
        replacementStream?.getTracks().forEach((track) => track.stop());
        isSwitchingVideoRef.current = false;
        syncTrackPresence(cameraStreamRef.current);
        setPermissionError("Could not flip camera.");
        return false;
      }
    }
  }, [acquireVideoStreamWithFallback, applyReplacementTrack, selectInputDevice, selectedVideoDeviceId, syncTrackPresence, videoInputDevices]);

  const stopScreenShare = useCallback(
    (onTrackReplaced?: (track: MediaStreamTrack | null) => void) => {
      const screen = screenStreamRef.current;
      if (screen) {
        screen.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
        screenStreamRef.current = null;
      }

      const camVideoTrack = cameraStreamRef.current?.getVideoTracks()[0] ?? null;
      if (camVideoTrack) {
        camVideoTrack.enabled = !isCameraOffRef.current;
      }

      const callback = onTrackReplaced ?? onScreenEndedCbRef.current;
      callback?.(camVideoTrack);
      onScreenEndedCbRef.current = undefined;

      setIsScreenSharing(false);
      setStream(cameraStreamRef.current);
    },
    []
  );

  const startScreenShare = useCallback(
    async (onTrackReplaced?: (track: MediaStreamTrack | null) => void): Promise<boolean> => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
        setPermissionError(
          "Screen sharing is not supported in mobile browsers. Please use a desktop browser to share your screen."
        );
        return false;
      }

      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            frameRate: { ideal: 30, max: 60 },
          },
          audio: false,
        });
        const screenTrack = displayStream.getVideoTracks()[0];
        if (!screenTrack) {
          displayStream.getTracks().forEach((t) => t.stop());
          return false;
        }
        screenTrack.contentHint = "detail";

        screenStreamRef.current = displayStream;
        onScreenEndedCbRef.current = onTrackReplaced;

        // Build a combined preview stream using existing audio + screen video
        const combined = new MediaStream();
        cameraStreamRef.current?.getAudioTracks().forEach((t) => combined.addTrack(t));
        combined.addTrack(screenTrack);

        onTrackReplaced?.(screenTrack);
        setIsScreenSharing(true);
        setStream(combined);

        screenTrack.onended = () => {
          stopScreenShare(onTrackReplaced);
        };

        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === "NotSupportedError") {
          setPermissionError(
            "Screen sharing is not supported in mobile browsers. Please use a desktop browser to share your screen."
          );
        }
        // User cancelled screen picker or permission denied
        return false;
      }
    },
    [stopScreenShare]
  );

  return {
    stream,
    cameraStream: cameraStreamRef.current,
    isMuted,
    isCameraOff,
    isScreenSharing,
    isLoading,
    permissionError,
    hasAudioTrack,
    hasVideoTrack,
    audioInputDevices,
    videoInputDevices,
    selectedAudioDeviceId,
    selectedVideoDeviceId,
    toggleMic,
    toggleCamera,
    setCameraOff,
    enableMicrophone,
    enableCamera,
    selectAudioInput,
    selectVideoInput,
    selectVideoDevice: selectVideoInput,
    flipCamera,
    refreshInputDevices,
    setMutedState,
    startScreenShare,
    stopScreenShare,
    stopAllTracks,
    retryMedia,
    ensureLiveMedia,
  };
}
