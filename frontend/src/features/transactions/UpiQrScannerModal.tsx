import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserQRCodeReader, IScannerControls } from '@zxing/browser';
import {
  Camera,
  CameraOff,
  QrCode,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { parseUpiQrPayload, ParsedUpiData } from '@/lib/upiQrParser';
import { formatCurrency } from '@/lib/utils';

export type ScannerState =
  | 'idle'
  | 'requesting'
  | 'scanning'
  | 'detected'
  | 'invalid_qr'
  | 'error'
  | 'stopped';

interface UpiQrScannerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onQrParsed: (data: ParsedUpiData) => void;
  onManualFallback?: () => void;
}

export const UpiQrScannerModal: React.FC<UpiQrScannerModalProps> = ({
  open,
  onOpenChange,
  onQrParsed,
  onManualFallback,
}) => {
  const [scannerState, setScannerState] = useState<ScannerState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [invalidPayload, setInvalidPayload] = useState<string | null>(null);
  const [detectedData, setDetectedData] = useState<ParsedUpiData | null>(null);
  const [manualInput, setManualInput] = useState<string>('');
  const [showManualPaste, setShowManualPaste] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const codeReaderRef = useRef<BrowserQRCodeReader | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const isStartingRef = useRef<boolean>(false);

  /**
   * Completely stops all active media streams and scanner loops.
   */
  const stopCameraStream = useCallback(() => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch (err) {
        console.warn('Error stopping ZXing scanner controls:', err);
      }
      controlsRef.current = null;
    }

    if (videoRef.current && videoRef.current.srcObject) {
      try {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => {
          track.stop();
          track.enabled = false;
        });
        videoRef.current.srcObject = null;
      } catch (err) {
        console.warn('Error stopping video stream tracks:', err);
      }
    }
  }, []);

  /**
   * Handles cleanup on modal close or unmount.
   */
  useEffect(() => {
    if (!open) {
      stopCameraStream();
      setScannerState('idle');
      setErrorMessage(null);
      setInvalidPayload(null);
      setDetectedData(null);
      setManualInput('');
      setShowManualPaste(false);
      isStartingRef.current = false;
    }
    return () => {
      stopCameraStream();
    };
  }, [open, stopCameraStream]);

  /**
   * Initiates camera access and begins continuous QR decoding.
   */
  const startScanning = async () => {
    // Prevent multiple concurrent scanning attempts
    if (isStartingRef.current || scannerState === 'scanning') return;
    isStartingRef.current = true;

    setErrorMessage(null);
    setInvalidPayload(null);
    setDetectedData(null);
    setScannerState('requesting');

    // Check browser mediaDevices support
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMessage(
        'Camera access is not supported by your browser or environment. Camera requires a secure HTTPS or localhost context.'
      );
      setScannerState('error');
      isStartingRef.current = false;
      return;
    }

    try {
      if (!codeReaderRef.current) {
        codeReaderRef.current = new BrowserQRCodeReader();
      }

      // Check available video devices
      const devices = await BrowserQRCodeReader.listVideoInputDevices();
      // Prefer back camera if mobile
      const backCamera = devices.find(
        (d) =>
          d.label.toLowerCase().includes('back') ||
          d.label.toLowerCase().includes('rear') ||
          d.label.toLowerCase().includes('environment')
      );
      const selectedDeviceId = backCamera ? backCamera.deviceId : undefined;

      if (!videoRef.current) {
        throw new Error('Video container element is not ready.');
      }

      setScannerState('scanning');

      const controls = await codeReaderRef.current.decodeFromVideoDevice(
        selectedDeviceId,
        videoRef.current,
        (result, error) => {
          if (result) {
            const rawText = result.getText();
            handleQrCodeResult(rawText);
          }
          if (error && error.name !== 'NotFoundException') {
            // Non-critical frame decode error, continue scanning
          }
        }
      );

      controlsRef.current = controls;
    } catch (err: any) {
      stopCameraStream();
      let friendlyError = 'Failed to access camera.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        friendlyError =
          'Camera permission was denied. Please allow camera access in your browser site permissions to scan QR codes.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        friendlyError = 'No camera device found on this system.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        friendlyError =
          'Camera is currently in use by another application or tab. Please close other camera apps and retry.';
      } else if (err.message) {
        friendlyError = err.message;
      }
      setErrorMessage(friendlyError);
      setScannerState('error');
    } finally {
      isStartingRef.current = false;
    }
  };

  /**
   * Evaluates decoded QR code data.
   */
  const handleQrCodeResult = (rawPayload: string) => {
    // Stop scanning once a code is detected
    stopCameraStream();

    const result = parseUpiQrPayload(rawPayload);

    if (result.success && result.data) {
      setDetectedData(result.data);
      setScannerState('detected');
    } else {
      setInvalidPayload(rawPayload);
      setErrorMessage(result.error || 'The scanned QR code is not a valid UPI payment QR code.');
      setScannerState('invalid_qr');
    }
  };

  /**
   * Confirms the parsed QR and transitions to the Add Transaction modal.
   */
  const handleProceedToForm = () => {
    if (detectedData) {
      onQrParsed(detectedData);
      onOpenChange(false);
    }
  };

  /**
   * Parses manually entered or pasted raw UPI URI.
   */
  const handleManualPayloadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    const result = parseUpiQrPayload(manualInput.trim());
    if (result.success && result.data) {
      onQrParsed(result.data);
      onOpenChange(false);
    } else {
      setErrorMessage(result.error || 'Invalid UPI QR URI.');
      setScannerState('invalid_qr');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden rounded-2xl bg-white border-slate-200 shadow-2xl">
        {/* Header */}
        <DialogHeader className="p-5 pb-3 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shadow-soft-sm">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-900">
                  Scan UPI QR Code
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Read merchant details, UPI ID and amount into transaction form
                </DialogDescription>
              </div>
            </div>
            <Badge variant="outline" className="text-[10px] font-semibold text-blue-700 bg-blue-50/70 border-blue-200">
              Read-Only
            </Badge>
          </div>
        </DialogHeader>

        {/* Body Container */}
        <div className="p-5 space-y-4">
          {/* Read-Only Safety Banner */}
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs text-blue-800">
            <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
            <div>
              <p className="font-semibold text-blue-900">Assisted Entry & Safe Preview</p>
              <p className="text-[11px] text-blue-700 mt-0.5 leading-relaxed">
                Scanning a QR only fills the transaction form. Kuber AI never initiates payments, transfers money, or marks transactions as verified without your review.
              </p>
            </div>
          </div>

          {/* Viewfinder / Scanner Area */}
          <div className="relative aspect-square max-h-[300px] w-full rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center border border-slate-800 shadow-inner">
            {/* Live Camera Video */}
            <video
              ref={videoRef}
              className={`absolute inset-0 h-full w-full object-cover ${
                scannerState === 'scanning' ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
              muted
              playsInline
              autoPlay
            />

            {/* Viewfinder Reticle Overlay during Scanning */}
            {scannerState === 'scanning' && (
              <div className="relative z-10 w-48 h-48 sm:w-56 sm:h-56 border-2 border-dashed border-white/60 rounded-2xl flex items-center justify-center">
                <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-blue-500 rounded-tl-lg" />
                <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-blue-500 rounded-tr-lg" />
                <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-blue-500 rounded-bl-lg" />
                <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-blue-500 rounded-br-lg" />
                {/* Animated Horizontal Laser Scan Line */}
                <div className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-blue-400 to-transparent animate-pulse" />
                <span className="absolute -bottom-7 text-[11px] font-medium text-white/80 bg-black/50 px-2.5 py-0.5 rounded-full">
                  Align QR within frame
                </span>
              </div>
            )}

            {/* Idle State Overlay */}
            {scannerState === 'idle' && (
              <div className="text-center p-6 space-y-3 z-10">
                <div className="h-12 w-12 rounded-2xl bg-white/10 text-white flex items-center justify-center mx-auto shadow-soft">
                  <Camera className="h-6 w-6 text-blue-400" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Camera is Ready</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-[240px] mx-auto">
                    Click start below to request camera access and scan any merchant UPI QR.
                  </p>
                </div>
                <Button
                  onClick={startScanning}
                  size="sm"
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs h-9 px-4 shadow-soft"
                >
                  <Camera className="h-3.5 w-3.5 mr-1.5" />
                  Start Camera Scanner
                </Button>
              </div>
            )}

            {/* Requesting Permission Overlay */}
            {scannerState === 'requesting' && (
              <div className="text-center p-6 space-y-3 z-10">
                <RefreshCw className="h-8 w-8 text-blue-400 animate-spin mx-auto" />
                <div>
                  <h4 className="text-sm font-bold text-white">Requesting Camera Access...</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Please approve camera permissions when prompted by your browser.
                  </p>
                </div>
              </div>
            )}

            {/* Stopped State Overlay */}
            {scannerState === 'stopped' && (
              <div className="text-center p-6 space-y-3 z-10">
                <div className="h-12 w-12 rounded-2xl bg-white/10 text-slate-400 flex items-center justify-center mx-auto">
                  <CameraOff className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Scanner Paused</h4>
                  <p className="text-xs text-slate-400 mt-1">Camera tracks have been released.</p>
                </div>
                <Button
                  onClick={startScanning}
                  size="sm"
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs h-9 px-4"
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                  Resume Scanning
                </Button>
              </div>
            )}

            {/* Detected State Overlay */}
            {scannerState === 'detected' && detectedData && (
              <div className="text-center p-6 space-y-3 z-10 bg-slate-900/90 inset-0 absolute flex flex-col items-center justify-center">
                <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shadow-soft">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">UPI QR Code Detected!</h4>
                  <p className="text-xs text-emerald-300 mt-0.5 font-medium">
                    {detectedData.payeeName || detectedData.payeeVpa}
                  </p>
                </div>
                {detectedData.amount ? (
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-xs px-3 py-1 font-bold">
                    {formatCurrency(detectedData.amount)}
                  </Badge>
                ) : (
                  <span className="text-[11px] text-slate-300">
                    Static QR (No amount preset; enter manually)
                  </span>
                )}
              </div>
            )}

            {/* Invalid QR State Overlay */}
            {scannerState === 'invalid_qr' && (
              <div className="text-center p-6 space-y-3 z-10 bg-slate-900/90 inset-0 absolute flex flex-col items-center justify-center">
                <div className="h-12 w-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                  <AlertTriangle className="h-7 w-7" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Unsupported QR Code</h4>
                  <p className="text-xs text-amber-300 mt-1 max-w-[260px] mx-auto line-clamp-2">
                    {errorMessage || 'Code did not match UPI standard format.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    onClick={startScanning}
                    size="sm"
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs h-8 px-3"
                  >
                    <RefreshCw className="h-3 w-3 mr-1" />
                    Retry Scan
                  </Button>
                </div>
              </div>
            )}

            {/* Camera Error / Permission Denied Overlay */}
            {scannerState === 'error' && (
              <div className="text-center p-6 space-y-3 z-10 bg-slate-900/90 inset-0 absolute flex flex-col items-center justify-center">
                <div className="h-12 w-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center">
                  <AlertCircle className="h-7 w-7" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Camera Unavailable</h4>
                  <p className="text-[11px] text-rose-300 mt-1 max-w-[260px] mx-auto leading-relaxed">
                    {errorMessage || 'Camera access could not be established.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    onClick={startScanning}
                    size="sm"
                    className="rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-semibold text-xs h-8 px-3"
                  >
                    <RefreshCw className="h-3 w-3 mr-1" />
                    Retry
                  </Button>
                  <Button
                    onClick={() => {
                      setShowManualPaste(true);
                      setScannerState('idle');
                    }}
                    variant="outline"
                    size="sm"
                    className="rounded-xl text-white border-white/20 hover:bg-white/10 text-xs h-8 px-3"
                  >
                    Paste URI
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Action Controls & States */}
          <div className="space-y-3">
            {scannerState === 'scanning' && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Scanning active...</span>
                </div>
                <Button
                  onClick={() => {
                    stopCameraStream();
                    setScannerState('stopped');
                  }}
                  variant="outline"
                  size="sm"
                  className="rounded-xl h-8 text-xs font-semibold"
                >
                  <CameraOff className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
                  Stop Camera
                </Button>
              </div>
            )}

            {/* Detected Confirmation Card */}
            {scannerState === 'detected' && detectedData && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-emerald-900">Extracted UPI Details</span>
                  <Badge variant="outline" className="text-[10px] text-emerald-700 border-emerald-300 bg-white">
                    Ready to populate
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-700 pt-1 font-mono text-[11px]">
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 font-sans block">Payee</span>
                    <span className="font-bold truncate block">{detectedData.payeeName || 'Unknown'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 font-sans block">UPI ID / VPA</span>
                    <span className="truncate block">{detectedData.payeeVpa}</span>
                  </div>
                  {detectedData.amount && (
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 font-sans block">Amount</span>
                      <span className="font-bold text-emerald-700">{formatCurrency(detectedData.amount)}</span>
                    </div>
                  )}
                  {detectedData.note && (
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 font-sans block">Note</span>
                      <span className="truncate block">{detectedData.note}</span>
                    </div>
                  )}
                </div>
                <Button
                  onClick={handleProceedToForm}
                  className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs h-9 mt-2 shadow-soft"
                >
                  Fill into Transaction Form
                  <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              </div>
            )}

            {/* Manual Payload Paste Fallback */}
            {showManualPaste ? (
              <form onSubmit={handleManualPayloadSubmit} className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Paste Raw UPI URI</span>
                  <button
                    type="button"
                    onClick={() => setShowManualPaste(false)}
                    className="text-slate-400 hover:text-slate-600 text-xs"
                  >
                    Cancel
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="upi://pay?pa=merchant@upi&am=250.00"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <Button type="submit" size="sm" className="w-full rounded-xl text-xs h-8 font-semibold">
                  Parse UPI URI
                </Button>
              </form>
            ) : (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => setShowManualPaste(true)}
                  className="text-blue-600 hover:text-blue-700 font-medium hover:underline flex items-center gap-1"
                >
                  <Info className="h-3 w-3" />
                  Have raw UPI URI? Paste directly
                </button>
                {onManualFallback && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onManualFallback();
                    }}
                    className="text-slate-500 hover:text-slate-700 font-medium hover:underline"
                  >
                    Enter Manually &rarr;
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

