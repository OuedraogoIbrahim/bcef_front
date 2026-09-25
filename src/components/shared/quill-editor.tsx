/**
 * Editeur de texte riche base sur Quill v2.
 *
 * - Charge les CSS de Quill une seule fois via import statique.
 * - S'integre directement avec le systeme de form-field (id, aria-*).
 * - La valeur exposee vers le parent est toujours le HTML produit par Quill.
 * - Quand la description est vide (editeur vierge), on renvoie '' pour que
 *   la validation `trim().length > 0` fonctionne correctement.
 * - Supporte `disabled` pour bloquer l'edition pendant la soumission.
 */

import 'quill/dist/quill.snow.css';
import './quill-editor.css';

import { useEffect, useRef } from 'react';
import Quill from 'quill';
import { cn } from '@/lib/utils';

export interface QuillEditorProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  'aria-invalid'?: true | undefined;
  'aria-describedby'?: string | undefined;
  'aria-required'?: true | undefined;
  className?: string;
}

/** Barre d'outils avec les formatages les plus utiles pour une annonce. */
const TOOLBAR_OPTIONS = [
  [{ header: [2, 3, false] }],
  ['bold', 'italic', 'underline', 'strike'],
  [{ list: 'ordered' }, { list: 'bullet' }],
  ['clean'],
];

/** Contenu Quill "vraiment vide" (pas de balises residuelles). */
const QUILL_EMPTY_HTML = '<p><br></p>';

export function QuillEditor({
  id,
  value,
  onChange,
  placeholder = 'Redigez votre description...',
  disabled = false,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedby,
  'aria-required': ariaRequired,
  className,
}: QuillEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const quillRef = useRef<Quill | null>(null);

  /* ------------------------------------------------------------------ */
  /* Initialisation de Quill (une seule fois)                           */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    if (!containerRef.current || quillRef.current) return;

    const quill = new Quill(containerRef.current, {
      theme: 'snow',
      placeholder,
      modules: { toolbar: TOOLBAR_OPTIONS },
    });

    quillRef.current = quill;

    /* Expose l'id sur l'editeur pour que le label cliquable fonctionne. */
    const editor = containerRef.current.querySelector<HTMLDivElement>('.ql-editor');
    if (editor) {
      if (id) editor.id = id;
      if (ariaDescribedby) editor.setAttribute('aria-describedby', ariaDescribedby);
      if (ariaRequired) editor.setAttribute('aria-required', 'true');
    }

    /* Hydratation initiale */
    if (value && value !== QUILL_EMPTY_HTML) {
      quill.clipboard.dangerouslyPasteHTML(value);
    }

    /* Emet les changements vers le parent */
    quill.on('text-change', () => {
      const html = containerRef.current?.querySelector('.ql-editor')?.innerHTML ?? '';
      onChange(html === QUILL_EMPTY_HTML ? '' : html);
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------------------------------------------ */
  /* Synchronisation value -> editeur (modification en mode edition)    */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    const quill = quillRef.current;
    if (!quill) return;

    const editorHtml =
      containerRef.current?.querySelector('.ql-editor')?.innerHTML ?? '';

    /* On evite le cycle onChange -> useEffect -> setContents -> onChange */
    if (value !== editorHtml) {
      quill.clipboard.dangerouslyPasteHTML(value ?? '');
      /* Deplace le curseur en fin de contenu */
      quill.setSelection(quill.getLength(), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  /* ------------------------------------------------------------------ */
  /* disabled                                                           */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    quillRef.current?.enable(!disabled);
  }, [disabled]);

  /* ------------------------------------------------------------------ */
  /* aria-invalid                                                        */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    const editor = containerRef.current?.querySelector<HTMLDivElement>('.ql-editor');
    if (!editor) return;
    if (ariaInvalid) {
      editor.setAttribute('aria-invalid', 'true');
    } else {
      editor.removeAttribute('aria-invalid');
    }
  }, [ariaInvalid]);

  return (
    <div
      className={cn('quill-wrapper', ariaInvalid && 'quill-wrapper--invalid', className)}
    >
      <div ref={containerRef} />
    </div>
  );
}

export default QuillEditor;
