import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useResumeStore } from "@/stores/resume-store";
import { Icon } from "@/components/Icon";
import {
  faXmark,
  faUser,
  faUpload,
  faExpand,
  faRotateLeft,
} from "@/lib/icons";
import { cn } from "@/lib/utils";
import {
  ReactCrop,
  centerCrop,
  convertToPixelCrop,
  makeAspectCrop,
  type PercentCrop,
  type PixelCrop,
} from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import * as Sentry from "@sentry/react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

type AspectId = "square" | "portrait" | "tall" | "wide" | "free";

const ASPECT_PRESETS: {
  id: AspectId;
  label: string;
  ratio: string;
  value: number | undefined;
}[] = [
  { id: "square", label: "Square", ratio: "1:1", value: 1 },
  { id: "portrait", label: "Portrait", ratio: "4:5", value: 4 / 5 },
  { id: "tall", label: "Tall", ratio: "3:4", value: 3 / 4 },
  { id: "wide", label: "Wide", ratio: "16:9", value: 16 / 9 },
  { id: "free", label: "Free", ratio: "Any", value: undefined },
];

type ImageSize = { width: number; height: number };

function createCenteredCrop(
  aspect: number,
  size: ImageSize,
  widthPercent = 82,
): PercentCrop {
  const crop = makeAspectCrop(
    { unit: "%", width: widthPercent },
    aspect,
    size.width,
    size.height,
  );
  return centerCrop(crop, size.width, size.height);
}

export function ProfileImageUpload() {
  const profileImage = useResumeStore(
    (s) => s.resume.personalInfo.profileImage,
  );
  const updatePersonalInfo = useResumeStore((s) => s.updatePersonalInfo);
  const removeProfileImage = useResumeStore((s) => s.removeProfileImage);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<ImageSize | null>(null);
  const [crop, setCrop] = useState<PercentCrop | undefined>(undefined);
  const [aspectId, setAspectId] = useState<AspectId>("square");

  const aspect = ASPECT_PRESETS.find((preset) => preset.id === aspectId)?.value;

  function resetCropState() {
    setImageSrc(null);
    setNaturalSize(null);
    setCrop(undefined);
    setAspectId("square");
  }

  function closeCropDialog() {
    setCropDialogOpen(false);
    resetCropState();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      resetCropState();
      setImageSrc(reader.result as string);
      setCropDialogOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function handleImageLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (!naturalWidth || !naturalHeight) return;
    const size = { width: naturalWidth, height: naturalHeight };
    setNaturalSize(size);
    setCrop(createCenteredCrop(aspect ?? 1, size));
  }

  function handleAspectChange(nextId: AspectId) {
    setAspectId(nextId);
    const nextAspect = ASPECT_PRESETS.find(
      (preset) => preset.id === nextId,
    )?.value;
    if (!nextAspect || !naturalSize) return;
    const widthPercent = Math.min(Math.max(crop?.width ?? 82, 24), 92);
    setCrop(createCenteredCrop(nextAspect, naturalSize, widthPercent));
  }

  function handleResetCrop() {
    if (!naturalSize) return;
    if (aspect) {
      setCrop(createCenteredCrop(aspect, naturalSize));
    } else {
      const imageAspect = naturalSize.width / naturalSize.height;
      setCrop(createCenteredCrop(imageAspect, naturalSize, 96));
    }
  }

  async function getCroppedImg() {
    if (!imageSrc || !crop || !naturalSize) return;
    const pixelCrop = convertToPixelCrop(
      crop,
      naturalSize.width,
      naturalSize.height,
    );

    Sentry.startSpan(
      { name: "Crop Profile Image", op: "image.crop" },
      (span) => {
        span.setAttribute("crop.width", pixelCrop.width);
        span.setAttribute("crop.height", pixelCrop.height);
        span.setAttribute("crop.aspect", aspectId);

        const image = new Image();
        image.onerror = () => {
          Sentry.captureException(new Error("Failed to load profile image"), {
            tags: { feature: "profile-image", stage: "load" },
            fingerprint: ["profile-image", "load"],
          });
        };
        image.onload = () => {
          const MAX_SIZE = 400;
          const { width, height } = pixelCrop;
          const scale = Math.min(MAX_SIZE / width, MAX_SIZE / height, 1);
          const outputW = Math.max(1, Math.round(width * scale));
          const outputH = Math.max(1, Math.round(height * scale));

          const canvas = document.createElement("canvas");
          canvas.width = outputW;
          canvas.height = outputH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            Sentry.captureException(
              new Error("Could not get 2D canvas context"),
              {
                tags: { feature: "profile-image", stage: "canvas-context" },
                fingerprint: ["profile-image", "canvas-context"],
              },
            );
            return;
          }
          ctx.drawImage(
            image,
            pixelCrop.x,
            pixelCrop.y,
            width,
            height,
            0,
            0,
            outputW,
            outputH,
          );

          let croppedImage: string;
          try {
            croppedImage = canvas.toDataURL("image/jpeg", 0.8);
          } catch (err) {
            Sentry.captureException(err, {
              tags: { feature: "profile-image", stage: "encode" },
              fingerprint: ["profile-image", "encode"],
            });
            return;
          }

          span.setAttribute("output.size", croppedImage.length);
          updatePersonalInfo("profileImage", croppedImage);
          closeCropDialog();
        };
        image.src = imageSrc;
      },
    );
  }

  function removeImage() {
    removeProfileImage();
  }

  return (
    <div className="flex flex-col items-center gap-2 shrink-0">
      <div className="relative w-20 h-20">
        <div className="w-full h-full rounded-full border-2 border-dashed border-muted-foreground/30 flex items-center justify-center overflow-hidden bg-muted">
          {profileImage ? (
            <img
              src={profileImage}
              alt="Profile"
              width={80}
              height={80}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          ) : (
            <Icon
              icon={faUser}
              className="h-8 w-8 text-muted-foreground/50"
              aria-hidden="true"
            />
          )}
        </div>
        {profileImage && (
          <button
            onClick={removeImage}
            aria-label="Remove profile photo"
            className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 hover:bg-destructive/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Icon icon={faXmark} className="h-3 w-3" />
          </button>
        )}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Upload profile photo"
      />
      <Button
        variant="outline"
        size="sm"
        className="h-10 text-sm sm:h-8 sm:text-xs cursor-pointer"
        onClick={() => fileInputRef.current?.click()}
      >
        <Icon icon={faUpload} className="h-3 w-3 mr-1" aria-hidden="true" />
        Upload Photo
      </Button>

      <Dialog
        open={cropDialogOpen}
        onOpenChange={(open) => {
          if (open) setCropDialogOpen(true);
          else closeCropDialog();
        }}
      >
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
          <DialogHeader className="border-b border-border/70 bg-muted/20 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Icon
                  icon={faExpand}
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                />
              </span>
              <div>
                <DialogTitle className="text-sm">
                  Crop Profile Photo
                </DialogTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Drag the frame to move it. Drag its edges or corners to
                  resize.
                </p>
              </div>
            </div>
          </DialogHeader>
          <div className="space-y-2.5 bg-background p-3">
            <div className="relative flex h-72 w-full items-center justify-center overflow-hidden rounded-lg bg-neutral-950 p-2 ring-1 ring-foreground/10">
              {imageSrc && (
                <ReactCrop
                  crop={crop}
                  onChange={(_pixelCrop: PixelCrop, percentCrop: PercentCrop) =>
                    setCrop(percentCrop)
                  }
                  aspect={aspect}
                  minWidth={40}
                  minHeight={40}
                  keepSelection
                  ruleOfThirds
                  className="crop-canvas"
                  style={{ maxHeight: 256 }}
                  ariaLabels={{
                    cropArea:
                      "Crop area. Drag to move, or use the handles to resize.",
                    nwDragHandle: "Resize crop from top left",
                    nDragHandle: "Resize crop from top",
                    neDragHandle: "Resize crop from top right",
                    eDragHandle: "Resize crop from right",
                    seDragHandle: "Resize crop from bottom right",
                    sDragHandle: "Resize crop from bottom",
                    swDragHandle: "Resize crop from bottom left",
                    wDragHandle: "Resize crop from left",
                  }}
                >
                  <img
                    src={imageSrc}
                    alt="Photo to crop"
                    onLoad={handleImageLoad}
                    draggable={false}
                  />
                </ReactCrop>
              )}
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/20 px-2.5 py-2">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">
                  Aspect ratio
                </span>
                <button
                  type="button"
                  onClick={handleResetCrop}
                  disabled={!naturalSize}
                  className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Icon
                    icon={faRotateLeft}
                    className="h-3 w-3"
                    aria-hidden="true"
                  />
                  Reset frame
                </button>
              </div>
              <div
                className="grid grid-cols-5 gap-1.5"
                role="group"
                aria-label="Crop aspect ratio"
              >
                {ASPECT_PRESETS.map((preset) => {
                  const selected = aspectId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleAspectChange(preset.id)}
                      className={cn(
                        "flex cursor-pointer flex-col items-center gap-0.5 rounded-md border px-1 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-foreground hover:bg-muted",
                      )}
                    >
                      <span className="text-[11px] leading-tight font-medium">
                        {preset.label}
                      </span>
                      <span
                        className={cn(
                          "font-mono text-[10px] leading-tight",
                          selected
                            ? "text-primary/80"
                            : "text-muted-foreground",
                        )}
                      >
                        {preset.ratio}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                {aspect
                  ? "Drag any corner handle to resize while keeping the ratio."
                  : "Free mode: drag any edge or corner to change the ratio."}
              </p>
            </div>
          </div>
          <DialogFooter className="border-t border-border/70 bg-muted/10 px-3 py-2">
            <Button variant="outline" size="sm" onClick={closeCropDialog}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={getCroppedImg}
              disabled={!crop || !naturalSize}
            >
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
