import React, { forwardRef } from 'react';
import { Check } from 'lucide-react';
import { DetectedImage } from '../image-detector';
import BrandLogo from '../../components/BrandLogo';

interface HoverSaveButtonProps {
  image: DetectedImage | null;
  onSave: (img: DetectedImage) => void;
  isSaved?: boolean;
  onHoverStateChange?: (isHovered: boolean) => void;
}

const HoverSaveButton = forwardRef<HTMLDivElement, HoverSaveButtonProps>(
  ({ image, onSave, isSaved, onHoverStateChange }, ref) => {
    if (!image) return null;

    const { rect } = image;
    // Guard if scrolled outside viewport
    if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) {
      return null;
    }

    const top = Math.max(6, rect.top + 6);
    const left = Math.max(6, rect.left + 6);

    const handleClick = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.nativeEvent && typeof (e.nativeEvent as any).stopImmediatePropagation === 'function') {
        (e.nativeEvent as any).stopImmediatePropagation();
      }
      onSave(image);
    };

    return (
      <div
        ref={ref}
        onMouseEnter={() => onHoverStateChange?.(true)}
        onMouseLeave={() => onHoverStateChange?.(false)}
        onPointerEnter={() => onHoverStateChange?.(true)}
        onPointerLeave={() => onHoverStateChange?.(false)}
        style={{
          position: 'fixed',
          top: `${top}px`,
          left: `${left}px`,
          zIndex: 2147483646,
          pointerEvents: 'auto',
        }}
        className="melanote-animate-fade-in"
      >
        <button
          type="button"
          onClick={handleClick}
          className={`melanote-compact-save-btn ${isSaved ? 'is-saved' : ''}`}
          title={isSaved ? 'Saved to queue' : 'Save image to LoomBoard'}
        >
          {isSaved ? (
            <Check
              className="h-[12px] w-[12px] text-white shrink-0"
              strokeWidth={2.5}
            />
          ) : (
            <BrandLogo size={13} className="shrink-0" />
          )}
          <span style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1 }}>
            {isSaved ? 'Saved' : 'Save'}
          </span>
        </button>
      </div>
    );
  }
);

HoverSaveButton.displayName = 'HoverSaveButton';

export default HoverSaveButton;
