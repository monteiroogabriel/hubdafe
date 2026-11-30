"use client";

import { ChevronLeft, ChevronRight, ImagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { imageMimeTypes } from "@/lib/storage/images";
import styles from "./profile-images.module.css";

export type ProfileImageAsset = { id: string; public_key: string };
type Photo = { asset_id: string; alt_text: string };

export function ImageUpload({ label, onFiles, multiple = false, disabled = false, status, errorId }: {
  label: string;
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  status?: { message: string; error?: boolean };
  errorId?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" hidden accept={imageMimeTypes.join(",")} multiple={multiple}
        disabled={disabled} onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) onFiles(files);
        }} />
      <button type="button" className="button secondary" disabled={disabled} aria-describedby={errorId}
        data-field-error={errorId} onClick={() => input.current?.click()}>
        <ImagePlus size={18} aria-hidden="true" /> {label}
      </button>
      {status && <p className={status.error ? "field-error" : "upload-status"}
        role={status.error ? "alert" : "status"}>{status.message}</p>}
    </>
  );
}

export function ProfileImagePreview({ asset, label }: { asset: ProfileImageAsset; label: string }) {
  return <img className={styles.preview} src={`/api/arquivos/${asset.public_key}`} alt={label}
    width={160} height={160} />;
}

export function ServicePhotoCarousel({ photos, assets, path, errors, onChange }: {
  photos: Photo[];
  assets: ProfileImageAsset[];
  path: string;
  errors: Record<string, string>;
  onChange: (photos: Photo[]) => void;
}) {
  const invalidIndex = photos.findIndex((_, index) => errors[`${path}.${index}`] || errors[`${path}.${index}.alt_text`]);
  const [selection, setSelection] = useState<{ id: string | undefined; invalidIndex: number }>();
  const selectedIndex = photos.findIndex(photo => photo.asset_id === selection?.id);
  const showInvalid = invalidIndex >= 0 && invalidIndex !== selection?.invalidIndex;
  const index = showInvalid ? invalidIndex : Math.max(0, selectedIndex);
  const photo = photos[index];

  if (!photo) return null;
  const asset = assets.find((item) => item.id === photo.asset_id);
  const photoPath = `${path}.${index}`;
  const imageError = errors[photoPath];
  const altError = errors[`${photoPath}.alt_text`];

  function selectPhoto(id: string | undefined) {
    setSelection({ id, invalidIndex });
  }

  function moveEarlier() {
    const ordered = [...photos];
    [ordered[index - 1], ordered[index]] = [ordered[index], ordered[index - 1]];
    selectPhoto(photo.asset_id);
    onChange(ordered);
  }

  return (
    <div className={styles.carousel} role="group" aria-label="Fotos do serviço">
      <div className={styles.slide}>
        {asset && <img src={`/api/arquivos/${asset.public_key}`} alt={photo.alt_text || "Prévia da foto do serviço"}
          width={520} height={320} />}
      </div>
      <div className={styles.controls}>
        <button type="button" className="subtle-button" aria-label="Foto anterior" disabled={index === 0}
          onClick={() => selectPhoto(photos[index - 1].asset_id)}>
          <ChevronLeft size={19} aria-hidden="true" />
        </button>
        <span role="status">{index + 1} de {photos.length}</span>
        <button type="button" className="subtle-button" aria-label="Próxima foto" disabled={index === photos.length - 1}
          onClick={() => selectPhoto(photos[index + 1].asset_id)}>
          <ChevronRight size={19} aria-hidden="true" />
        </button>
      </div>
      <label className="field">Descrição da foto
        <input value={photo.alt_text} maxLength={200} aria-invalid={!!altError}
          aria-describedby={altError ? `error-${photoPath}.alt_text` : undefined} onChange={(event) => {
          const alt_text = event.target.value;
          selectPhoto(photo.asset_id);
          onChange(photos.map((item, position) => position === index ? { ...item, alt_text } : item));
        }} />
        {altError && <span id={`error-${photoPath}.alt_text`} className="field-error" role="alert">{altError}</span>}
      </label>
      <div className="actions">
        <button type="button" className="subtle-button" data-field-error={imageError ? "" : undefined}
          aria-describedby={imageError ? `error-${photoPath}` : undefined} onClick={() => {
          selectPhoto((photos[index + 1] ?? photos[index - 1])?.asset_id);
          onChange(photos.filter((_, position) => position !== index));
        }}>Remover foto</button>
        {index > 0 && <button type="button" className="subtle-button" onClick={moveEarlier}>Mover antes</button>}
      </div>
      {imageError && <span id={`error-${photoPath}`} className="field-error" role="alert">{imageError}</span>}
    </div>
  );
}
