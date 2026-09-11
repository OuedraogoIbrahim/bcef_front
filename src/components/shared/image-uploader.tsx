/**
 * Sélecteur d'images pour l'étape 2 de la création d'annonce.
 *
 * Ne fait aucun appel réseau : il gère la sélection, la validation locale
 * (nombre, type, poids) et le choix de la photo principale, puis remonte la
 * liste au parent qui décide quand l'envoyer. C'est la convention backend n° 1
 * — l'entité est créée d'abord, les fichiers ensuite — qui impose cette
 * séparation.
 *
 * Les aperçus passent par `URL.createObjectURL`, révoqués au démontage pour ne
 * pas retenir les fichiers en mémoire.
 */

import { useEffect, useRef, useState } from 'react';
import { ImagePlusIcon, StarIcon, Trash2Icon, UploadCloudIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { LISTING_IMAGE_RULES } from '@/lib/constants';
import { formatFileSize } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface ImageUploaderProps {
  files: File[];
  onFilesChange: (files: File[]) => void;
  /** Index de la photo principale dans `files`. */
  primaryIndex: number;
  onPrimaryIndexChange: (index: number) => void;
  maxFiles?: number;
  maxSizeBytes?: number;
  accept?: string;
  disabled?: boolean;
  className?: string;
}

/** Pourquoi un fichier est refusé, ou `null` s'il est acceptable. */
function rejectionReason(
  file: File,
  maxSizeBytes: number,
  mimes: readonly string[],
): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase();
  const validExtensions = ['jpg', 'jpeg', 'png', 'webp'];
  const hasValidExt = extension ? validExtensions.includes(extension) : false;
  // Tolérance pour Windows / navigateurs où file.type peut être vide ou 'image/pjpeg'
  const hasValidMime = file.type
    ? mimes.includes(file.type) || file.type.startsWith('image/')
    : hasValidExt;

  if (!hasValidMime && !hasValidExt) {
    return `${file.name} : format non accepté (JPG, PNG ou WebP). Format détecté : "${file.type || 'aucun'}".`;
  }

  if (file.size > maxSizeBytes) {
    return `${file.name} : ${formatFileSize(file.size)} dépasse la limite de ${formatFileSize(maxSizeBytes)}.`;
  }

  return null;
}

export function ImageUploader({
  files,
  onFilesChange,
  primaryIndex,
  onPrimaryIndexChange,
  maxFiles = LISTING_IMAGE_RULES.maxFiles,
  maxSizeBytes = LISTING_IMAGE_RULES.maxSizeBytes,
  accept = LISTING_IMAGE_RULES.accept,
  disabled = false,
  className,
}: ImageUploaderProps) {
  const input = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [rejections, setRejections] = useState<string[]>([]);

  /**
   * Aperçus générés via `URL.createObjectURL`.
   */
  const [previews, setPreviews] = useState<Array<{ file: File; url: string }>>([]);

  useEffect(() => {
    console.log('[ImageUploader] useEffect previews update. Files count:', files.length);
    const next = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setPreviews(next);

    return () => {
      console.log('[ImageUploader] Cleanup revoking', next.length, 'previews');
      next.forEach((preview) => URL.revokeObjectURL(preview.url));
    };
  }, [files]);

  const remaining = maxFiles - files.length;

  const addFiles = (incoming: FileList | File[]) => {
    const candidates = Array.from(incoming);
    console.log('[ImageUploader] addFiles invoked with', candidates.length, 'candidates:', candidates);
    const problems: string[] = [];
    const accepted: File[] = [];

    for (const file of candidates) {
      console.log(`[ImageUploader] File info: name="${file.name}", type="${file.type}", size=${file.size} bytes`);
      const reason = rejectionReason(file, maxSizeBytes, LISTING_IMAGE_RULES.mimes);

      if (reason) {
        console.warn(`[ImageUploader] File rejected:`, reason);
        problems.push(reason);
        continue;
      }

      // Un même fichier resélectionné ne doit pas être envoyé deux fois.
      const duplicate = files.some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified,
      );

      if (duplicate) {
        console.warn(`[ImageUploader] Duplicate file skipped: ${file.name}`);
        continue;
      }

      accepted.push(file);
    }

    const room = accepted.slice(0, Math.max(0, remaining));
    console.log(`[ImageUploader] Accepted: ${accepted.length}, remaining quota: ${remaining}, room added: ${room.length}`);

    if (accepted.length > room.length) {
      problems.push(`Seules ${maxFiles} photos peuvent être envoyées.`);
    }

    setRejections(problems);
    if (room.length > 0) {
      const nextFiles = [...files, ...room];
      console.log('[ImageUploader] Triggering onFilesChange with new files count:', nextFiles.length);
      onFilesChange(nextFiles);
    }
  };

  const removeAt = (index: number) => {
    console.log('[ImageUploader] removeAt index:', index);
    const next = files.filter((_, position) => position !== index);
    onFilesChange(next);

    // La photo principale suit le décalage, et retombe sur la première si
    // c'était elle qu'on vient de retirer.
    if (index === primaryIndex) onPrimaryIndexChange(0);
    else if (index < primaryIndex) onPrimaryIndexChange(primaryIndex - 1);
  };

  return (
    <div className={cn('space-y-3', className)}>
      {/* Zone de dépôt ------------------------------------------------------ */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled && remaining > 0) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          if (disabled || remaining <= 0) return;
          console.log('[ImageUploader] Files dropped via drag-and-drop');
          const droppedFiles = event.dataTransfer.files ? Array.from(event.dataTransfer.files) : [];
          if (droppedFiles.length > 0) addFiles(droppedFiles);
        }}
        className={cn(
          'rounded-xl border border-dashed p-6 text-center transition-colors',
          isDragging ? 'border-brand bg-brand-muted/40' : 'bg-muted/30',
          (disabled || remaining <= 0) && 'opacity-60',
        )}
      >
        <span className="mx-auto mb-3 grid size-10 place-items-center rounded-lg bg-background text-muted-foreground">
          <UploadCloudIcon className="size-5" />
        </span>

        <p className="text-sm font-medium">
          Glissez vos photos ici, ou parcourez vos fichiers
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          JPG, PNG ou WebP — {formatFileSize(maxSizeBytes)} par photo,{' '}
          {maxFiles} photos maximum.
        </p>

        <input
          ref={input}
          type="file"
          accept={accept}
          multiple
          hidden
          onChange={(event) => {
            const raw = event.target.files;
            console.log('[ImageUploader] input onChange raw files count:', raw?.length);
            const selected = raw ? Array.from(raw) : [];
            // Réinitialiser la valeur après avoir extrait les fichiers pour permettre
            // de resélectionner le même fichier si besoin
            event.target.value = '';
            if (selected.length > 0) {
              console.log('[ImageUploader] Extracted files array:', selected);
              addFiles(selected);
            }
          }}
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-4"
          disabled={disabled || remaining <= 0}
          onClick={() => {
            console.log('[ImageUploader] Choisir des photos button clicked');
            input.current?.click();
          }}
        >
          <ImagePlusIcon />
          {remaining > 0 ? 'Choisir des photos' : 'Limite atteinte'}
        </Button>
      </div>

      {rejections.length > 0 ? (
        <ul className="space-y-1 text-xs text-destructive">
          {rejections.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}

      {/* Aperçus ----------------------------------------------------------- */}
      {previews.length > 0 ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {files.length} photo{files.length > 1 ? 's' : ''} sélectionnée
              {files.length > 1 ? 's' : ''}
              {remaining > 0 ? ` — ${remaining} encore possible${remaining > 1 ? 's' : ''}` : ''}
            </p>
            <p className="text-xs text-muted-foreground">
              La photo principale s'affiche dans le catalogue.
            </p>
          </div>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {previews.map((preview, index) => {
              const isPrimary = index === primaryIndex;

              return (
                <li
                  key={preview.url}
                  className={cn(
                    'group relative overflow-hidden rounded-lg border bg-muted',
                    isPrimary && 'ring-2 ring-brand ring-offset-2 ring-offset-background',
                  )}
                >
                  <img
                    src={preview.url}
                    alt=""
                    className="aspect-4/3 w-full object-cover"
                  />

                  {isPrimary ? (
                    <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[0.65rem] font-medium text-brand-foreground">
                      <StarIcon className="size-2.5" />
                      Principale
                    </span>
                  ) : null}

                  <div className="absolute inset-x-0 bottom-0 flex gap-1 bg-gradient-to-t from-black/70 to-transparent p-1.5">
                    {isPrimary ? null : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 flex-1 text-xs"
                        disabled={disabled}
                        onClick={() => onPrimaryIndexChange(index)}
                      >
                        <StarIcon className="size-3" />
                        Principale
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon-sm"
                      className="size-7"
                      disabled={disabled}
                      aria-label={`Retirer ${preview.file.name}`}
                      onClick={() => removeAt(index)}
                    >
                      <Trash2Icon className="size-3" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}

export default ImageUploader;
