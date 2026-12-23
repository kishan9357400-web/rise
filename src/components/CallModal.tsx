import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  SwitchCamera,
  Video as VideoIcon,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { callService, startCallTone } from '../services/callService';
import { CallSignalingSession, CallType, UserProfile } from '../types/rise';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

type CallUiPhase =
  | 'incoming'
  | 'calling'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'declined'
  | 'missed'
  | 'ended';

interface CallModalProps {
  isOpen: boolean;
  role: 'outgoing' | 'incoming';
  callType: CallType;
  participant: UserProfile;
  currentUser: UserProfile;
  incomingCall?: CallSignalingSession | null;
  onEndCall: () => void;
}

export const CallModal: React.FC<CallModalProps> = ({
  isOpen,
  role,
  callType,
  participant,
  currentUser,
  incomingCall = null,
  onEndCall,
}) => {
  const [phase, setPhase] = useState<CallUiPhase>(role === 'incoming' ? 'incoming' : 'calling');
  const [callSeconds, setCallSeconds] = useState(0);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [iceConnected, setIceConnected] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);

  const callIdRef = useRef<string | null>(incomingCall?.id || null);
  const callDocCreatedRef = useRef(false);
  const remoteDescAppliedRef = useRef(false);
  const pendingLocalCandidatesRef = useRef<RTCIceCandidate[]>([]);
  const pendingRemoteCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const seenRemoteCandidateIdsRef = useRef<Set<string>>(new Set());

  const callDocUnsubRef = useRef<(() => void) | null>(null);
  const remoteCandUnsubRef = useRef<(() => void) | null>(null);
  const stopToneRef = useRef<(() => void) | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const missedTimeoutRef = useRef<number | null>(null);
  const closeTimeoutRef = useRef<number | null>(null);
  const disposedRef = useRef(false);
  const terminalRef = useRef(false);
  const isSpeakerOnRef = useRef(isSpeakerOn);

  useEffect(() => {
    isSpeakerOnRef.current = isSpeakerOn;
  }, [isSpeakerOn]);

  const stopRingtone = useCallback(() => {
    if (stopToneRef.current) {
      stopToneRef.current();
      stopToneRef.current = null;
    }
  }, []);

  const cleanupCall = useCallback(() => {
    stopRingtone();
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (missedTimeoutRef.current) {
      window.clearTimeout(missedTimeoutRef.current);
      missedTimeoutRef.current = null;
    }
    if (callDocUnsubRef.current) {
      callDocUnsubRef.current();
      callDocUnsubRef.current = null;
    }
    if (remoteCandUnsubRef.current) {
      remoteCandUnsubRef.current();
      remoteCandUnsubRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.onconnectionstatechange = null;
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    remoteStreamRef.current = null;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    pendingLocalCandidatesRef.current = [];
    pendingRemoteCandidatesRef.current = [];
    seenRemoteCandidateIdsRef.current.clear();
    callDocCreatedRef.current = false;
    remoteDescAppliedRef.current = false;
  }, [stopRingtone]);

  const scheduleClose = useCallback(
    (delayMs: number) => {
      if (closeTimeoutRef.current) {
        window.clearTimeout(closeTimeoutRef.current);
      }
      closeTimeoutRef.current = window.setTimeout(() => {
        if (!disposedRef.current) {
          onEndCall();
        }
      }, delayMs);
    },
    [onEndCall]
  );

  // Sync streams into mounted DOM video/audio elements whenever UI phase changes
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current && callType === 'video' && !isCameraOff) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
        void localVideoRef.current.play().catch(() => {});
      }
    }
    if (remoteStreamRef.current) {
      if (callType === 'video' && remoteVideoRef.current) {
        if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
          remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
        remoteVideoRef.current.muted = !isSpeakerOn;
        void remoteVideoRef.current.play().catch(() => {});
      } else if (callType === 'audio' && remoteAudioRef.current) {
        if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
          remoteAudioRef.current.srcObject = remoteStreamRef.current;
        }
        remoteAudioRef.current.muted = !isSpeakerOn;
        void remoteAudioRef.current.play().catch(() => {});
      }
    }
  }, [phase, isCameraOff, isSpeakerOn, callType, hasRemoteVideo]);

  // Run live call duration timer strictly while phase === 'connected'
  useEffect(() => {
    if (phase === 'connected') {
      setCallSeconds(0);
      if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = window.setInterval(() => {
        setCallSeconds((s) => s + 1);
      }, 1000);
      return () => {
        if (timerIntervalRef.current) {
          window.clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
      };
    }
    return undefined;
  }, [phase]);

  const acquireLocalMedia = useCallback(
    async (initialFacing: 'user' | 'environment'): Promise<MediaStream> => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera and microphone access is not supported in this browser.');
      }
      const isFront = initialFacing === 'user';
      const videoConstraints: MediaTrackConstraints | boolean =
        callType === 'video'
          ? isFront
            ? {
                facingMode: 'user',
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }
            : {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }
          : false;

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: videoConstraints,
        });
      } catch {
        // Fallback without ideal dimensions if device rejects them
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: callType === 'video',
        });
      }

      // Enforce natural zoom: 1 on front camera when supported
      if (isFront && callType === 'video') {
        try {
          const videoTrack = stream.getVideoTracks()[0];
          if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
            const cap = videoTrack.getCapabilities() as MediaTrackCapabilities & {
              zoom?: { min: number; max: number };
            };
            if (cap && cap.zoom) {
              await videoTrack.applyConstraints({
                advanced: [{ zoom: 1 } as MediaTrackConstraintSet],
              });
            }
          }
        } catch {
          // ignore unsupported zoom constraints
        }
      }

      return stream;
    },
    [callType]
  );

  const attachRemoteTrackHandler = useCallback(
    (pc: RTCPeerConnection) => {
      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      pc.ontrack = (event) => {
        const incomingTracks =
          event.streams && event.streams[0]
            ? event.streams[0].getTracks()
            : [event.track];

        incomingTracks.forEach((track) => {
          if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
            remoteStream.addTrack(track);
          }
          if (track.kind === 'video') {
            setHasRemoteVideo(true);
            track.onunmute = () => setHasRemoteVideo(true);
            track.onended = () => {
              const hasActiveVideo = remoteStream
                .getVideoTracks()
                .some((vt) => vt.readyState === 'live');
              setHasRemoteVideo(hasActiveVideo);
            };
          }
        });

        if (callType === 'video' && remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
          remoteVideoRef.current.muted = !isSpeakerOnRef.current;
          void remoteVideoRef.current.play().catch(() => {});
        } else if (callType === 'audio' && remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.muted = !isSpeakerOnRef.current;
          void remoteAudioRef.current.play().catch(() => {});
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          setIceConnected(true);
        } else if (state === 'failed' || state === 'closed') {
          setIceConnected(false);
        }
      };
    },
    [callType]
  );

  const handleRemoteTerminalStatus = useCallback(
    (nextStatus: 'declined' | 'ended' | 'missed') => {
      if (terminalRef.current) return;
      terminalRef.current = true;
      stopRingtone();
      cleanupCall();
      setPhase(nextStatus);
      scheduleClose(nextStatus === 'declined' ? 1200 : 750);
    },
    [cleanupCall, scheduleClose, stopRingtone]
  );

  const startOutgoingCall = useCallback(async () => {
    cleanupCall();
    terminalRef.current = false;
    setErrorMessage('');
    setPhase('calling');
    setCallSeconds(0);
    setHasRemoteVideo(false);
    setIceConnected(false);

    try {
      const localStream = await acquireLocalMedia('user');
      if (disposedRef.current || terminalRef.current) {
        localStream.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = localStream;
      if (localVideoRef.current && callType === 'video') {
        localVideoRef.current.srcObject = localStream;
        void localVideoRef.current.play().catch(() => {});
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnectionRef.current = pc;
      attachRemoteTrackHandler(pc);

      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream);
      });

      const callId = callService.createCallId();
      callIdRef.current = callId;

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        if (callDocCreatedRef.current && callIdRef.current) {
          void callService.addIceCandidate(
            callIdRef.current,
            'caller',
            currentUser.id,
            event.candidate
          );
        } else {
          pendingLocalCandidatesRef.current.push(event.candidate);
        }
      };

      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: callType === 'video',
      });
      await pc.setLocalDescription(offer);

      if (disposedRef.current || terminalRef.current) return;

      // Subscribe to signaling doc updates before creating so no answer is missed
      callDocUnsubRef.current = callService.subscribeCallDoc(callId, (session) => {
        if (!session || disposedRef.current) return;

        if (
          session.status === 'connected' &&
          session.answer &&
          !remoteDescAppliedRef.current &&
          peerConnectionRef.current
        ) {
          remoteDescAppliedRef.current = true;
          stopRingtone();
          if (missedTimeoutRef.current) {
            window.clearTimeout(missedTimeoutRef.current);
            missedTimeoutRef.current = null;
          }
          const activePc = peerConnectionRef.current;
          void activePc
            .setRemoteDescription(new RTCSessionDescription(session.answer))
            .then(async () => {
              const queued = [...pendingRemoteCandidatesRef.current];
              pendingRemoteCandidatesRef.current = [];
              for (const c of queued) {
                try {
                  await activePc.addIceCandidate(new RTCIceCandidate(c));
                } catch {
                  // ignore stale ICE candidate
                }
              }
              if (!disposedRef.current && !terminalRef.current) {
                setPhase('connected');
              }
            })
            .catch((err) => {
              console.warn('Error setting remote answer SDP:', err);
              setErrorMessage('Failed to complete WebRTC handshake.');
            });
        } else if (session.status === 'declined') {
          handleRemoteTerminalStatus('declined');
        } else if (session.status === 'ended' || session.status === 'missed') {
          handleRemoteTerminalStatus(session.status);
        }
      });

      // Listen for callee ICE candidates
      remoteCandUnsubRef.current = callService.subscribeRemoteIceCandidates(
        callId,
        'callee',
        (cand) => {
          if (seenRemoteCandidateIdsRef.current.has(cand.id)) return;
          seenRemoteCandidateIdsRef.current.add(cand.id);
          const candidateInit: RTCIceCandidateInit = {
            candidate: cand.candidate,
            sdpMid: cand.sdpMid ?? undefined,
            sdpMLineIndex: cand.sdpMLineIndex ?? undefined,
            usernameFragment: cand.usernameFragment ?? undefined,
          };
          const activePc = peerConnectionRef.current;
          if (activePc && activePc.remoteDescription) {
            void activePc.addIceCandidate(new RTCIceCandidate(candidateInit)).catch(() => {});
          } else {
            pendingRemoteCandidatesRef.current.push(candidateInit);
          }
        }
      );

      // Persist call offer document in Firestore
      await callService.createCallOffer({
        callId,
        caller: currentUser,
        callee: participant,
        callType,
        offer,
      });

      callDocCreatedRef.current = true;
      const buffered = [...pendingLocalCandidatesRef.current];
      pendingLocalCandidatesRef.current = [];
      buffered.forEach((cand) => {
        void callService.addIceCandidate(callId, 'caller', currentUser.id, cand);
      });

      if (!disposedRef.current && !terminalRef.current) {
        setPhase('ringing');
        stopToneRef.current = startCallTone('outgoing');

        // Auto-timeout after 45s if unanswered
        missedTimeoutRef.current = window.setTimeout(() => {
          if (!terminalRef.current && callIdRef.current) {
            void callService.updateCallStatus(callIdRef.current, 'missed', currentUser.id);
            handleRemoteTerminalStatus('missed');
          }
        }, 45_000);
      }
    } catch (err) {
      console.error('Outgoing WebRTC call failed:', err);
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Microphone or camera permission is required to place a call.';
      setErrorMessage(msg);
      if (callIdRef.current) {
        void callService.updateCallStatus(callIdRef.current, 'ended', currentUser.id);
      }
      terminalRef.current = true;
      setPhase('ended');
      cleanupCall();
      scheduleClose(1800);
    }
  }, [
    acquireLocalMedia,
    attachRemoteTrackHandler,
    callType,
    cleanupCall,
    currentUser,
    handleRemoteTerminalStatus,
    participant,
    scheduleClose,
    stopRingtone,
  ]);

  const handleAcceptIncomingCall = async () => {
    if (!incomingCall || terminalRef.current) return;
    stopRingtone();
    setErrorMessage('');
    setPhase('connecting');

    try {
      const localStream = await acquireLocalMedia('user');
      if (disposedRef.current || terminalRef.current) {
        localStream.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = localStream;
      if (localVideoRef.current && callType === 'video') {
        localVideoRef.current.srcObject = localStream;
        void localVideoRef.current.play().catch(() => {});
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnectionRef.current = pc;
      attachRemoteTrackHandler(pc);

      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream);
      });

      pc.onicecandidate = (event) => {
        if (!event.candidate || !callIdRef.current) return;
        void callService.addIceCandidate(
          callIdRef.current,
          'callee',
          currentUser.id,
          event.candidate
        );
      };

      await pc.setRemoteDescription(new RTCSessionDescription(incomingCall.offer));
      remoteDescAppliedRef.current = true;

      // Subscribe to caller ICE candidates
      remoteCandUnsubRef.current = callService.subscribeRemoteIceCandidates(
        incomingCall.id,
        'caller',
        (cand) => {
          if (seenRemoteCandidateIdsRef.current.has(cand.id)) return;
          seenRemoteCandidateIdsRef.current.add(cand.id);
          const candidateInit: RTCIceCandidateInit = {
            candidate: cand.candidate,
            sdpMid: cand.sdpMid ?? undefined,
            sdpMLineIndex: cand.sdpMLineIndex ?? undefined,
            usernameFragment: cand.usernameFragment ?? undefined,
          };
          const activePc = peerConnectionRef.current;
          if (activePc && activePc.remoteDescription) {
            void activePc.addIceCandidate(new RTCIceCandidate(candidateInit)).catch(() => {});
          }
        }
      );

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await callService.acceptCallWithAnswer(incomingCall.id, answer);

      if (!disposedRef.current && !terminalRef.current) {
        setPhase('connected');
      }
    } catch (err) {
      console.error('Accept incoming WebRTC call failed:', err);
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not access microphone/camera to accept call.';
      setErrorMessage(msg);
      await callService.updateCallStatus(incomingCall.id, 'ended', currentUser.id);
      terminalRef.current = true;
      setPhase('ended');
      cleanupCall();
      scheduleClose(1800);
    }
  };

  const handleDeclineIncomingCall = async () => {
    if (terminalRef.current) return;
    terminalRef.current = true;
    stopRingtone();
    setPhase('declined');
    const targetId = callIdRef.current || incomingCall?.id;
    cleanupCall();
    if (targetId) {
      await callService.updateCallStatus(targetId, 'declined', currentUser.id);
    }
    onEndCall();
  };

  const handleEndCall = async () => {
    if (terminalRef.current) return;
    terminalRef.current = true;
    stopRingtone();
    const targetId = callIdRef.current;
    setPhase('ended');
    cleanupCall();
    if (targetId) {
      await callService.updateCallStatus(targetId, 'ended', currentUser.id);
    }
    scheduleClose(500);
  };

  // Lifecycle bootstrapper
  useEffect(() => {
    disposedRef.current = false;

    if (!isOpen) {
      cleanupCall();
      return;
    }

    if (role === 'outgoing') {
      void startOutgoingCall();
    } else if (role === 'incoming' && incomingCall) {
      terminalRef.current = false;
      callIdRef.current = incomingCall.id;
      setPhase('incoming');
      setCallSeconds(0);
      setHasRemoteVideo(false);
      setIceConnected(false);
      setErrorMessage('');
      stopToneRef.current = startCallTone('incoming');

      // Watch if caller cancels before we accept or either side hangs up
      callDocUnsubRef.current = callService.subscribeCallDoc(incomingCall.id, (session) => {
        if (!session || disposedRef.current) return;
        if (session.status === 'ended' || session.status === 'missed' || session.status === 'declined') {
          handleRemoteTerminalStatus(session.status);
        }
      });
    }

    return () => {
      disposedRef.current = true;
      if (closeTimeoutRef.current) {
        window.clearTimeout(closeTimeoutRef.current);
        closeTimeoutRef.current = null;
      }
      if (!terminalRef.current && callIdRef.current && authUserAvailable(currentUser.id)) {
        const activeId = callIdRef.current;
        callIdRef.current = null;
        void callService.updateCallStatus(activeId, 'ended', currentUser.id);
      }
      cleanupCall();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, role, incomingCall?.id, callType, participant.id]);

  // Toggle Mute Microphone
  const toggleMute = () => {
    const nextMuted = !isMicMuted;
    setIsMicMuted(nextMuted);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
  };

  // Toggle Video Camera
  const toggleCamera = () => {
    const nextCamOff = !isCameraOff;
    setIsCameraOff(nextCamOff);
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !nextCamOff;
      });
    }
  };

  // Flip Front / Back Camera Lens during Video Call
  const handleFlipCamera = async () => {
    if (callType !== 'video' || !localStreamRef.current) return;
    const prevFacing = facingMode;
    const nextFacing = prevFacing === 'user' ? 'environment' : 'user';
    setErrorMessage('');

    const oldVideoTrack = localStreamRef.current.getVideoTracks()[0];
    if (oldVideoTrack) {
      oldVideoTrack.stop();
      localStreamRef.current.removeTrack(oldVideoTrack);
    }

    const acquireCameraTrack = async (targetFacing: 'user' | 'environment') => {
      const isFront = targetFacing === 'user';
      const constraints: MediaTrackConstraints = isFront
        ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
        : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };

      let newStream: MediaStream;
      try {
        newStream = await navigator.mediaDevices.getUserMedia({ video: constraints });
      } catch {
        newStream = await navigator.mediaDevices.getUserMedia({ video: true });
      }

      const track = newStream.getVideoTracks()[0];
      if (!track) {
        newStream.getTracks().forEach((t) => t.stop());
        throw new Error('No camera track returned.');
      }

      if (isFront && typeof track.getCapabilities === 'function') {
        try {
          const cap = track.getCapabilities() as MediaTrackCapabilities & {
            zoom?: { min: number; max: number };
          };
          if (cap && cap.zoom) {
            await track.applyConstraints({
              advanced: [{ zoom: 1 } as MediaTrackConstraintSet],
            });
          }
        } catch {
          // ignore
        }
      }
      return track;
    };

    try {
      const newVideoTrack = await acquireCameraTrack(nextFacing);
      if (disposedRef.current || !localStreamRef.current) {
        newVideoTrack.stop();
        return;
      }

      newVideoTrack.enabled = !isCameraOff;
      localStreamRef.current.addTrack(newVideoTrack);
      setFacingMode(nextFacing);

      if (peerConnectionRef.current) {
        const sender = peerConnectionRef.current
          .getSenders()
          .find((s) => s.track && s.track.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newVideoTrack);
        }
      }

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
        void localVideoRef.current.play().catch(() => {});
      }
    } catch (err) {
      console.warn('Failed to flip camera during call:', err);
      setErrorMessage('Could not switch camera.');
      try {
        const fallbackTrack = await acquireCameraTrack(prevFacing);
        if (disposedRef.current || !localStreamRef.current) {
          fallbackTrack.stop();
          return;
        }
        fallbackTrack.enabled = !isCameraOff;
        localStreamRef.current.addTrack(fallbackTrack);
        if (peerConnectionRef.current) {
          const sender = peerConnectionRef.current
            .getSenders()
            .find((s) => s.track && s.track.kind === 'video');
          if (sender) {
            await sender.replaceTrack(fallbackTrack);
          }
        }
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
          void localVideoRef.current.play().catch(() => {});
        }
      } catch {
        // leave error message visible
      }
    }
  };

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60)
      .toString()
      .padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  if (!isOpen) return null;

  const statusText =
    phase === 'incoming'
      ? callType === 'video'
        ? 'Incoming Video Call...'
        : 'Incoming Audio Call...'
      : phase === 'calling'
        ? 'Starting Call...'
        : phase === 'ringing'
          ? 'Ringing...'
          : phase === 'connecting'
            ? 'Connecting...'
            : phase === 'connected'
              ? formatTimer(callSeconds)
              : phase === 'declined'
                ? 'Call Declined'
                : phase === 'missed'
                  ? 'No Answer'
                  : 'Call Ended';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${callType === 'video' ? 'Video' : 'Audio'} call with ${participant.displayName}`}
      className="fixed inset-0 z-[95] h-[100dvh] w-full bg-zinc-950 flex flex-col justify-between overflow-hidden select-none overscroll-y-contain"
    >
      {/* Hidden audio output element for Audio Calls */}
      {callType === 'audio' && (
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      )}

      {/* Background / Video Stage */}
      {callType === 'video' ? (
        <div className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden">
          {/* Remote Video Stream */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />

          {/* Ambient Avatar Backdrop shown until remote video stream is live */}
          {(!hasRemoteVideo || phase !== 'connected') && (
            <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-zinc-950/75 to-black/90 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
              <div className="relative mb-4">
                <Avatar user={participant} size="xl" />
                {(phase === 'calling' || phase === 'ringing' || phase === 'incoming') && (
                  <div className="absolute inset-0 rounded-full border-4 border-red-500 animate-ping opacity-35" />
                )}
              </div>
              <h3 className="font-display font-bold text-xl text-white flex items-center gap-2">
                <span>{participant.displayName}</span>
                <VerifiedBadge user={participant} size="sm" />
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">@{participant.username}</p>
              <p className="text-xs font-semibold text-zinc-300 mt-3">{statusText}</p>
            </div>
          )}

          {/* Local Camera Picture-in-Picture (PIP) Window */}
          {phase !== 'incoming' && (
            <div className="absolute top-20 right-4 z-20 w-28 sm:w-36 aspect-[9/16] rounded-2xl overflow-hidden bg-zinc-900 border-2 border-white/30 shadow-2xl">
              {isCameraOff ? (
                <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-900 text-zinc-500 text-[10px] p-2 text-center">
                  <VideoOff className="w-5 h-5 mb-1" />
                  <span>Camera Off</span>
                </div>
              ) : (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{
                    transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
                  }}
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute bottom-1 left-2 text-[9px] font-bold text-white/90 drop-shadow">
                You
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Audio Call Ambient Screen */
        <div className="absolute inset-0 bg-gradient-to-b from-zinc-900 via-zinc-950 to-black flex flex-col items-center justify-center p-6 text-center">
          <div className="relative mb-6">
            <div
              className={`w-32 h-32 sm:w-40 sm:h-40 rounded-full flex items-center justify-center transition-all ${
                phase === 'connected'
                  ? 'border-4 border-emerald-500/40 shadow-[0_0_50px_rgba(16,185,129,0.25)]'
                  : 'border-4 border-red-500/40 shadow-[0_0_50px_rgba(220,38,38,0.25)]'
              }`}
            >
              <Avatar user={participant} size="xl" />
            </div>
            {(phase === 'calling' || phase === 'ringing' || phase === 'incoming') && (
              <div className="absolute inset-0 rounded-full border-2 border-red-500 animate-ping opacity-40" />
            )}
          </div>

          <h3 className="font-display font-bold text-2xl text-white flex items-center gap-2 justify-center">
            <span>{participant.displayName}</span>
            <VerifiedBadge user={participant} size="sm" />
          </h3>
          <p className="text-sm text-zinc-400 mt-1">@{participant.username}</p>
        </div>
      )}

      {/* Top Bar: Caller Details & Status Indicator */}
      <div className="relative z-30 pt-safe px-5 py-4 flex items-center justify-between gap-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border border-white/20">
            <Avatar user={participant} size="sm" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-bold text-sm text-white truncate">
                {participant.displayName}
              </span>
              <VerifiedBadge user={participant} size="xs" />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span
                className={`font-semibold tabular-nums ${
                  phase === 'connected'
                    ? 'text-emerald-400'
                    : phase === 'ended' || phase === 'declined' || phase === 'missed'
                      ? 'text-red-400'
                      : 'text-amber-400 animate-pulse'
                }`}
              >
                {statusText}
              </span>
              <span className="text-zinc-500">·</span>
              <span className="text-zinc-400">
                {phase === 'connected' && !iceConnected
                  ? 'Establishing peer audio/video...'
                  : callType === 'video'
                    ? 'Live Video Call'
                    : 'Live Audio Call'}
              </span>
            </div>
          </div>
        </div>

        {errorMessage && (
          <div className="px-3 py-1 rounded-full bg-red-950/90 border border-red-800 text-[11px] text-red-200 max-w-[220px] truncate">
            {errorMessage}
          </div>
        )}
      </div>

      {/* Bottom Floating Control Dock */}
      <div className="relative z-30 pb-safe pb-8 px-6 pt-10 flex flex-col items-center gap-6 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
        {phase === 'incoming' ? (
          <div className="flex items-center justify-center gap-10">
            {/* Decline Incoming Call */}
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDeclineIncomingCall()}
                aria-label="Decline call"
                className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer shadow-xl ring-4 ring-red-500/30"
              >
                <PhoneOff className="w-7 h-7" />
              </button>
              <span className="text-xs font-semibold text-zinc-300">Decline</span>
            </div>

            {/* Accept Incoming Call */}
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => void handleAcceptIncomingCall()}
                aria-label="Accept call"
                className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer shadow-xl ring-4 ring-emerald-500/35 animate-pulse"
              >
                {callType === 'video' ? (
                  <VideoIcon className="w-7 h-7" />
                ) : (
                  <Phone className="w-7 h-7" />
                )}
              </button>
              <span className="text-xs font-semibold text-emerald-300">Accept</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-4 sm:gap-6 flex-wrap">
            {/* Mute Mic Button */}
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`w-13 h-13 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-lg ${
                isMicMuted
                  ? 'bg-red-600 text-white ring-4 ring-red-500/30'
                  : 'bg-zinc-800/90 hover:bg-zinc-700 text-white border border-white/10'
              }`}
            >
              {isMicMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>

            {/* Speaker Toggle Button */}
            <button
              type="button"
              onClick={() => setIsSpeakerOn((s) => !s)}
              aria-label={isSpeakerOn ? 'Mute call audio' : 'Unmute call audio'}
              className={`w-13 h-13 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-lg ${
                isSpeakerOn
                  ? 'bg-zinc-800/90 hover:bg-zinc-700 text-white border border-white/10'
                  : 'bg-zinc-900 text-zinc-500 border border-white/10'
              }`}
            >
              {isSpeakerOn ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
            </button>

            {/* Video-Only: Camera On/Off Toggle */}
            {callType === 'video' && (
              <button
                type="button"
                onClick={toggleCamera}
                aria-label={isCameraOff ? 'Turn on camera' : 'Turn off camera'}
                className={`w-13 h-13 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-lg ${
                  isCameraOff
                    ? 'bg-red-600 text-white ring-4 ring-red-500/30'
                    : 'bg-zinc-800/90 hover:bg-zinc-700 text-white border border-white/10'
                }`}
              >
                {isCameraOff ? <VideoOff className="w-6 h-6" /> : <VideoIcon className="w-6 h-6" />}
              </button>
            )}

            {/* Video-Only: Flip Camera (front / back) */}
            {callType === 'video' && (
              <button
                type="button"
                onClick={() => void handleFlipCamera()}
                disabled={isCameraOff}
                aria-label="Switch camera lens"
                className="w-13 h-13 rounded-full bg-zinc-800/90 hover:bg-zinc-700 text-white border border-white/10 flex items-center justify-center transition-all active:scale-90 disabled:opacity-40 cursor-pointer shadow-lg"
              >
                <SwitchCamera className="w-6 h-6" />
              </button>
            )}

            {/* End Call Button */}
            <button
              type="button"
              onClick={() => void handleEndCall()}
              aria-label="End call"
              className="w-14 h-14 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer shadow-xl ring-4 ring-red-500/30"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
          </div>
        )}

        <p className="text-[11px] text-zinc-500 font-medium">
          Live WebRTC Peer-to-Peer Session · Rise Messenger
        </p>
      </div>
    </div>
  );
};

function authUserAvailable(uid: string | undefined): boolean {
  return Boolean(uid && uid.length > 0);
}
