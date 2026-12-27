import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  X,
  Camera,
  Image as ImageIcon,
  FileText,
  Upload,
  Trash2,
  Loader2,
  Wand2,
  AlertCircle,
  Check,
} from 'lucide-react';
import {
  IDEA_CATEGORIES,
  VALIDATION,
  formatBytes,
  type Attachment,
  type Idea,
  type IdeaCategory,
  type Language,
  type UserProfile,
} from '../lib/types';
import { PRESET_COVERS } from '../lib/sampleIdeas';
import { t } from '../lib/i18n';
import { createIdea, updateIdea, uploadIdeaAttachment, validateUploadFile } from '../services/ideasService';

interface AiSuggestion {
  improvedTitle?: string;
  improvedDescription?: string;
  suggestedCategory?: IdeaCategory;
  suggestedTags?: string[];
  nextSteps?: string[];
  answer?: string;
}

interface IdeaEditorModalProps {
  open: boolean;
  editingIdea: Idea | null;
  author: UserProfile | null;
  language: Language;
  onClose: () => void;
  onSaved: (idea: Idea | null, isEdit: boolean) => void;
  onRequireAuth: () => void;
}

export function IdeaEditorModal({
  open,
  editingIdea,
  author,
  language,
  onClose,
  onSaved,
  onRequireAuth,
}: IdeaEditorModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IdeaCategory>('Technology');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [coverImageUrl, setCoverImageUrl] = useState<string>(PRESET_COVERS[0].url);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // AI Idea Assistant state
  const [showAi, setShowAi] = useState(false);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<AiSuggestion | null>(null);

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (editingIdea) {
      setTitle(editingIdea.title);
      setDescription(editingIdea.description);
      setCategory(editingIdea.category);
      setTags(editingIdea.tags || []);
      setCoverImageUrl(editingIdea.coverImageUrl || PRESET_COVERS[0].url);
      setAttachments(editingIdea.attachments || []);
    } else {
      setTitle('');
      setDescription('');
      setCategory('Technology');
      setTags([]);
      setCoverImageUrl(PRESET_COVERS[1].url);
      setAttachments([]);
    }
    setTagInput('');
    setError('');
    setAiError('');
    setAiResult(null);
    setAiQuestion('');
  }, [open, editingIdea]);

  if (!open) return null;

  const handleAddTag = () => {
    const clean = tagInput.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, VALIDATION.TAG_MAX_LEN);
    if (!clean || tags.includes(clean) || tags.length >= VALIDATION.MAX_TAGS) return;
    setTags([...tags, clean]);
    setTagInput('');
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!author) {
      onRequireAuth();
      return;
    }
    setError('');
    const remaining = VALIDATION.MAX_ATTACHMENTS - attachments.length;
    if (remaining <= 0) {
      setError(`You can attach up to ${VALIDATION.MAX_ATTACHMENTS} files per idea.`);
      return;
    }

    const picked = Array.from(files).slice(0, remaining);
    for (const file of picked) {
      const err = validateUploadFile(file);
      if (err) {
        setError(err);
        return;
      }
    }

    setUploading(true);
    try {
      const uploaded: Attachment[] = [];
      for (const file of picked) {
        const att = await uploadIdeaAttachment(author.uid, file);
        uploaded.push(att);
        if (file.type.startsWith('image/') && uploaded.length === 1) {
          setCoverImageUrl(att.url);
        }
      }
      setAttachments((prev) => [...prev, ...uploaded].slice(0, VALIDATION.MAX_ATTACHMENTS));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      if (msg.includes('storage/') || msg.toLowerCase().includes('unauthorized') || msg.toLowerCase().includes('bucket')) {
        setError('File upload requires Firebase Storage to be enabled with matching rules in your Firebase Console. You can still publish your idea now with text and curated visuals.');
      } else {
        setError(msg);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleAiAssist = async (mode: 'refine' | 'expand' | 'ask') => {
    setAiError('');
    setAiResult(null);
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          category,
          mode,
          language,
          question: aiQuestion,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI Assistant request failed.');
      setAiResult(data as AiSuggestion);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI Idea Assistant.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiSuggestion = () => {
    if (!aiResult) return;
    if (aiResult.improvedTitle) setTitle(aiResult.improvedTitle.slice(0, VALIDATION.TITLE_MAX));
    if (aiResult.improvedDescription) {
      const stepsText = aiResult.nextSteps?.length
        ? `\n\nNext Steps:\n${aiResult.nextSteps.map((s, idx) => `${idx + 1}. ${s}`).join('\n')}`
        : '';
      setDescription(`${aiResult.improvedDescription}${stepsText}`.slice(0, VALIDATION.DESC_MAX));
    }
    if (aiResult.suggestedCategory && IDEA_CATEGORIES.includes(aiResult.suggestedCategory)) {
      setCategory(aiResult.suggestedCategory);
    }
    if (aiResult.suggestedTags?.length) {
      const cleaned = aiResult.suggestedTags
        .map((tg) => tg.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, VALIDATION.TAG_MAX_LEN))
        .filter(Boolean)
        .slice(0, VALIDATION.MAX_TAGS);
      setTags(cleaned);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!author) {
      onRequireAuth();
      return;
    }
    setError('');
    if (title.trim().length < VALIDATION.TITLE_MIN) {
      setError(`Title must be at least ${VALIDATION.TITLE_MIN} characters.`);
      return;
    }
    if (description.trim().length < VALIDATION.DESC_MIN) {
      setError(`Description must be at least ${VALIDATION.DESC_MIN} characters.`);
      return;
    }

    setSubmitting(true);
    try {
      if (editingIdea) {
        await updateIdea({
          ideaId: editingIdea.id,
          title,
          description,
          category,
          tags,
          coverImageUrl,
          attachments,
        });
        onSaved(
          {
            ...editingIdea,
            title: title.trim(),
            description: description.trim(),
            category,
            tags,
            coverImageUrl,
            attachments,
          },
          true
        );
      } else {
        const created = await createIdea({
          author,
          title,
          description,
          category,
          tags,
          coverImageUrl,
          attachments,
        });
        onSaved(created, false);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish your idea. Check your email verification status.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 md:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {editingIdea ? 'Edit Idea' : t(language, 'shareIdea')}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAi((prev) => !prev)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                showAi
                  ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
              {t(language, 'aiAssistTitle')}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close editor"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto clean-scroll grid grid-cols-1 lg:grid-cols-12">
          <form
            onSubmit={handleSubmit}
            className={`p-6 space-y-5 ${showAi ? 'lg:col-span-7 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800' : 'lg:col-span-12'}`}
          >
            {error && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Idea Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION.TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Give your idea a crisp, memorable title"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as IdeaCategory)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                >
                  {IDEA_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {t(language, `cat_${cat}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Description
              </label>
              <textarea
                rows={6}
                required
                maxLength={VALIDATION.DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain the problem, how your idea works, materials or steps needed, and who benefits…"
                className="w-full px-3.5 py-2.5 text-sm leading-relaxed rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] resize-y"
              />
              <div className="mt-1 text-right text-[11px] text-slate-400 tabular-nums">
                {description.length} / {VALIDATION.DESC_MAX}
              </div>
            </div>

            {/* Tags */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tags (up to {VALIDATION.MAX_TAGS})
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  maxLength={VALIDATION.TAG_MAX_LEN}
                  placeholder="solar, education, prototype"
                  className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  Add Tag
                </button>
              </div>
              {tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                  {tags.map((tg) => (
                    <button
                      key={tg}
                      type="button"
                      onClick={() => setTags(tags.filter((x) => x !== tg))}
                      className="inline-flex items-center gap-1 hover:text-red-600 cursor-pointer"
                    >
                      <span>{tg}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Cover Visual Picker */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Cover Visual
              </label>
              <div className="grid grid-cols-5 gap-2">
                {PRESET_COVERS.map((preset) => {
                  const selected = coverImageUrl === preset.url;
                  return (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setCoverImageUrl(preset.url)}
                      className={`relative aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        selected ? 'border-[#1D4ED8]' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                      title={preset.label}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {selected && (
                        <div className="absolute inset-0 bg-[#1D4ED8]/25 flex items-center justify-center">
                          <Check className="w-4 h-4 text-white" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Upload Options */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Attachments (Images, PDF, Documents — max 10 MB each)
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
                <input
                  ref={galleryRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
                <input
                  ref={pdfRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
                <input
                  ref={docRef}
                  type="file"
                  accept=".txt,.md,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />

                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => cameraRef.current?.click()}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Camera
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => galleryRef.current?.click()}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Gallery / Image
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => pdfRef.current?.click()}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  PDF
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => docRef.current?.click()}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Document
                </button>
                {uploading && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#1D4ED8] dark:text-blue-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Uploading…
                  </span>
                )}
              </div>

              {attachments.length > 0 && (
                <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {attachments.map((att, idx) => (
                    <li key={`${att.name}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-slate-700 dark:text-slate-300">
                        {att.name} · <span className="text-slate-400 tabular-nums">{formatBytes(att.size)}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAttachments(attachments.filter((_, i) => i !== idx))}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={`Remove ${att.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                {t(language, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={submitting || uploading}
                className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingIdea ? 'Save Changes' : 'Publish Idea'}
              </button>
            </div>
          </form>

          {/* AI Idea Assistant Panel */}
          {showAi && (
            <aside className="lg:col-span-5 p-6 bg-slate-50 dark:bg-slate-900/50 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t(language, 'aiAssistTitle')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Polish clarity, suggest categories and tags, or turn a quick note into a structured blueprint.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleAiAssist('refine')}
                  className="py-2 px-3 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {t(language, 'aiRefine')}
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleAiAssist('expand')}
                  className="py-2 px-3 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {t(language, 'aiExpand')}
                </button>
              </div>

              <div className="space-y-2">
                <textarea
                  rows={2}
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                  placeholder={t(language, 'aiAskPlaceholder')}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 resize-none"
                />
                <button
                  type="button"
                  disabled={aiLoading || !aiQuestion.trim()}
                  onClick={() => handleAiAssist('ask')}
                  className="w-full py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 cursor-pointer disabled:opacity-40"
                >
                  Ask Assistant
                </button>
              </div>

              {aiLoading && (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
                  Thinking through your idea…
                </div>
              )}

              {aiError && (
                <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  {aiError}
                </div>
              )}

              {aiResult && (
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3 text-xs">
                  {aiResult.answer ? (
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {aiResult.answer}
                    </p>
                  ) : (
                    <>
                      {aiResult.improvedTitle && (
                        <div>
                          <div className="text-[11px] font-medium text-slate-400 mb-0.5">Suggested Title</div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {aiResult.improvedTitle}
                          </div>
                        </div>
                      )}
                      {aiResult.improvedDescription && (
                        <div>
                          <div className="text-[11px] font-medium text-slate-400 mb-0.5">Suggested Description</div>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto clean-scroll">
                            {aiResult.improvedDescription}
                          </p>
                        </div>
                      )}
                      {aiResult.suggestedTags && aiResult.suggestedTags.length > 0 && (
                        <div className="text-slate-500 dark:text-slate-400">
                          {aiResult.suggestedCategory} · {aiResult.suggestedTags.join(' · ')}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={applyAiSuggestion}
                        className="w-full py-2 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
                      >
                        {t(language, 'aiApply')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
