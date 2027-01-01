"use client";

import { Group, Slider, Stack } from "@mantine/core";
import { IconRotateClockwise2, IconZoomIn, IconZoomOut } from "@tabler/icons-react";
import { type ReactElement, useState } from "react";
import Cropper from "react-easy-crop";
import { ActionIconButton } from "#ActionIconButton/index.js";
import type { ImageCrop } from "#ImageCropper/cropImage.js";

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const ZOOM_STEP = 0.01;
const QUARTER_TURN = 90;
const FULL_TURN = 360;

export interface ImageCropperProps {
  disabled?: boolean;
  /** Object URL, data URL, or a URL on an origin that sends CORS headers. */
  imageUrl: string;
  labels: {
    /** What the image area does, for a screen reader. The arrow keys move the image. */
    area: string;
    rotate: string;
    zoom: string;
  };
  /** Runs when the user stops moving the image. Pass the value to `cropImage`. */
  onCropChange: (crop: ImageCrop) => void;
}

/**
 * Fits an image in a circle: drag to move, pinch, scroll or slide to zoom, and turn it.
 *
 * The crop is a square. The circle only shows what an avatar keeps in view.
 */
export function ImageCropper({
  disabled = false,
  imageUrl,
  labels,
  onCropChange,
}: ImageCropperProps): ReactElement {
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [rotation, setRotation] = useState(0);

  return (
    <Stack gap="sm">
      <div className="imageCropperViewport" inert={disabled}>
        <Cropper
          aspect={1}
          crop={position}
          cropperProps={{ "aria-label": labels.area, role: "group" }}
          cropShape="round"
          disableAutomaticStylesInjection
          image={imageUrl}
          maxZoom={MAX_ZOOM}
          mediaProps={{ alt: "", crossOrigin: "anonymous" }}
          minZoom={MIN_ZOOM}
          objectFit="cover"
          onCropChange={setPosition}
          onCropComplete={(_percentages, area) => onCropChange({ area, rotation })}
          onZoomChange={setZoom}
          rotation={rotation}
          showGrid={false}
          zoom={zoom}
        />
      </div>
      <Group gap="sm" wrap="nowrap">
        <IconZoomOut aria-hidden size={20} />
        <Slider
          disabled={disabled}
          flex={1}
          label={null}
          max={MAX_ZOOM}
          min={MIN_ZOOM}
          onChange={setZoom}
          step={ZOOM_STEP}
          thumbLabel={labels.zoom}
          value={zoom}
        />
        <IconZoomIn aria-hidden size={20} />
        <ActionIconButton
          aria-label={labels.rotate}
          disabled={disabled}
          icon={<IconRotateClockwise2 />}
          onClick={() => setRotation((current) => (current + QUARTER_TURN) % FULL_TURN)}
          size={44}
          variant="default"
        />
      </Group>
    </Stack>
  );
}
