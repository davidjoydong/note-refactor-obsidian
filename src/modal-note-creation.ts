import NRDoc, { ReplaceMode } from './doc';
import NRFile from './file';
import { App, Editor, getLinkpath, MarkdownView, TFile } from 'obsidian';
import ObsidianFile from './obsidian-file';
import { NoteRefactorSettings } from './settings';

export default class ModalNoteCreation {
    app: App;
    settings: NoteRefactorSettings;
    content: string;
    doc: NRDoc;
    obsFile: ObsidianFile;
    file: NRFile
    editor: Editor;
    mode: ReplaceMode;
    fileNameInput: HTMLInputElement;
    currentView?: MarkdownView;
    
    constructor(app: App, settings: NoteRefactorSettings, doc :NRDoc, file: NRFile, obsFile:ObsidianFile, content: string, editor: Editor, mode: ReplaceMode, currentView?: MarkdownView) {
      this.app = app;
      this.settings = settings;
      this.content = content;
      this.doc = doc;
      this.obsFile = obsFile;
      this.file = file;
      this.editor = editor;
      this.mode = mode;
      this.currentView = currentView;
    }
    
      async create(fileName: string) : Promise<void> {
        fileName = this.file.sanitisedFileName(fileName);
        const { currentView, currentFile } = this.getCurrentFile();
        if (!currentFile) { return; }
        const filePath = await this.obsFile.createOrAppendFile(fileName, '', currentView);
        if (!filePath) { return; }
        const templatedContent = await this.templatedContent(this.content, currentFile, filePath, fileName);
        await this.obsFile.createOrAppendFile(fileName, templatedContent, currentView)
        await this.doc.replaceContent(fileName, filePath, this.editor, currentFile, templatedContent, this.content, this.mode);
        if(this.settings.openNewNote){
          await this.app.workspace.openLinkText(fileName, getLinkpath(filePath), true);
        }
      }

      async append(file: TFile, existingContent?: string) {
        const { currentFile } = this.getCurrentFile();
        if (!currentFile) { return; }
        const templatedContent = await this.templatedContent(this.content, currentFile, file.path, file.basename);
        if (existingContent === undefined) {
          const currentContent = await this.app.vault.read(file);
          existingContent = currentContent.length > 0 ? currentContent + '\n\n' : '';
        }
        await this.app.vault.modify(file, existingContent + templatedContent);
        await this.doc.replaceContent(file.basename, file.path, this.editor, currentFile, templatedContent, this.content, this.mode);
        if(this.settings.openNewNote){
          await this.app.workspace.openLinkText(file.basename, getLinkpath(file.path), true);
        }
      }

      getCurrentFile(): {currentView: MarkdownView | null, currentFile: TFile | null} {
        const currentView = this.currentView ?? this.app.workspace.getActiveViewOfType(MarkdownView);
        const currentFile = currentView?.file ?? null;
        return {currentView, currentFile};
      }

      private async templatedContent(note: string, currentFile: TFile, filePath: string, fileName: string) {
        if(this.settings.refactoredNoteTemplate !== undefined && this.settings.refactoredNoteTemplate !== '') {
          const currentFileLink = await this.doc.markdownLink(currentFile.path);
          const fileLink = await this.doc.markdownLink(filePath);
          return this.doc.templatedContent(note, this.settings.refactoredNoteTemplate, currentFile.basename, currentFileLink, fileName, fileLink, filePath, note);
        }
        return note;
      }
  }