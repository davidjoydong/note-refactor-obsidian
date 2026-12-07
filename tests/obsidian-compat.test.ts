/**
 * @jest-environment jsdom
 */
import { describe, expect, it, jest } from '@jest/globals';
import * as fs from 'fs';
import * as path from 'path';

const mockNoticeMessages: string[] = [];

function mockCreateObsidian() {
    class MockPlugin {
        app: any;
        manifest: any;
        commands: any[] = [];
        settingTabs: any[] = [];

        constructor(app: any, manifest: any) {
            this.app = app;
            this.manifest = manifest;
        }

        async loadData() {
            return {};
        }

        async saveData(_data: any) {}

        addCommand(command: any) {
            this.commands.push(command);
            return command;
        }

        addSettingTab(tab: any) {
            this.settingTabs.push(tab);
        }
    }

    class MockPluginSettingTab {
        app: any;
        plugin: any;
        containerEl: HTMLElement;

        constructor(app: any, plugin: any) {
            this.app = app;
            this.plugin = plugin;
            this.containerEl = document.createElement('div');
        }
    }

    class MockFuzzySuggestModal {
        app: any;
        inputEl: HTMLInputElement;
        emptyStateText: string = '';

        constructor(app: any) {
            this.app = app;
            this.inputEl = document.createElement('input');
        }

        setPlaceholder(_placeholder: string) {}
        setInstructions(_instructions: any[]) {}
        open() {}
    }

    class MockMarkdownView {}
    class MockTFile {}

    class MockNotice {
        message: string;
        constructor(message: string) {
            this.message = message;
            mockNoticeMessages.push(message);
        }
    }

    return {
        Plugin: MockPlugin,
        PluginSettingTab: MockPluginSettingTab,
        FuzzySuggestModal: MockFuzzySuggestModal,
        MarkdownView: MockMarkdownView,
        TFile: MockTFile,
        Notice: MockNotice,
        Setting: class MockSetting {
            constructor(_el: HTMLElement) {}
        },
        normalizePath: (p: string) => p.replace(/\/+/g, '/').replace(/^\/|\/$/g, '') || '/',
        getLinkpath: (p: string) => p,
    };
}

jest.mock('obsidian', () => mockCreateObsidian(), { virtual: true });

import * as obsidian from 'obsidian';
import NoteRefactor from '../src/main';
import NoteRefactorModal from '../src/note-modal';
import { NoteRefactorSettingsTab } from '../src/settings-tab';
import ModalNoteCreation from '../src/modal-note-creation';

function createMockApp(activeView: any = null) {
    return {
        vault: {
            getMarkdownFiles: (): any[] => [],
            getRoot: () => ({ path: '/' }),
            getAbstractFileByPath: (): any => null,
            adapter: {
                exists: async () => false,
                read: async () => '',
                write: async () => {},
            },
            create: async () => ({}),
            createFolder: async () => {},
            read: async () => '',
            modify: async () => {},
        },
        fileManager: {
            generateMarkdownLink: () => '[[link]]',
        },
        workspace: {
            getActiveViewOfType: jest.fn(() => activeView),
            openLinkText: jest.fn(async () => {}),
        },
    };
}

describe('Obsidian 1.15+ ES6 class & API compatibility', () => {
    it('loads plugin, registers commands, and creates settings tab with native ES6 base classes', async () => {
        const app = createMockApp();
        const plugin = new NoteRefactor(app as any, { id: 'note-refactor-obsidian', version: '1.8.3' } as any);

        await plugin.onload();

        expect((plugin as any).commands).toHaveLength(8);
        expect((plugin as any).settingTabs).toHaveLength(1);
        expect((plugin as any).settingTabs[0]).toBeInstanceOf(NoteRefactorSettingsTab);
    });

    it('uses getActiveViewOfType and Notice in editModeGuard when no active markdown view', async () => {
        mockNoticeMessages.length = 0;
        const app = createMockApp(null);
        const plugin = new NoteRefactor(app as any, {} as any);
        await plugin.onload();

        const cmd = jest.fn();
        plugin.editModeGuard(cmd);

        expect(app.workspace.getActiveViewOfType).toHaveBeenCalledWith(obsidian.MarkdownView);
        expect(cmd).not.toHaveBeenCalled();
        expect(mockNoticeMessages).toContain('Please use Note Refactor plugin in edit mode');
    });

    it('instantiates NoteRefactorModal cleanly against native ES6 FuzzySuggestModal', () => {
        const app = createMockApp();
        const modalCreation = new ModalNoteCreation(
            app as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            'test content',
            {} as any,
            'replace-selection'
        );
        const modal = new NoteRefactorModal(app as any, modalCreation);

        expect(modal).toBeInstanceOf(obsidian.FuzzySuggestModal);
        expect(modal.getItems()).toEqual([]);
    });

    it('compiled main.js bundle instantiates cleanly against native ES6 Obsidian classes', async () => {
        const mainJsPath = path.resolve(__dirname, '..', 'main.js');
        if (!fs.existsSync(mainJsPath)) {
            return;
        }

        const bundleCode = fs.readFileSync(mainJsPath, 'utf8');

        // Must emit native ES6 class syntax rather than ES5 _super.call / _super.apply
        expect(bundleCode).toMatch(/class NoteRefactor extends obsidian\.Plugin/);
        expect(bundleCode).toMatch(/class NoteRefactorSettingsTab extends obsidian\.PluginSettingTab/);
        expect(bundleCode).toMatch(/class NoteRefactorModal extends obsidian\.FuzzySuggestModal/);
        expect(bundleCode).not.toContain('_super.apply(this, arguments)');
        expect(bundleCode).not.toContain('_super.call(this,');

        // Execute the compiled bundle in jsdom context with native ES6 Obsidian base classes
        const mockObsidian = mockCreateObsidian();
        const moduleObj: { exports: any } = { exports: {} };
        const sandboxRequire = (id: string) => {
            if (id === 'obsidian') return mockObsidian;
            throw new Error(`Unexpected require in bundle: ${id}`);
        };
        const wrapper = new Function('exports', 'require', 'module', bundleCode);
        wrapper(moduleObj.exports, sandboxRequire, moduleObj);

        const BundlePlugin = moduleObj.exports;
        const app = createMockApp();
        const instance = new BundlePlugin(app, { id: 'note-refactor-obsidian', version: '1.8.3' });
        await instance.onload();

        expect(instance.commands).toHaveLength(8);
        expect(instance.settingTabs).toHaveLength(1);
        expect(() => instance.loadModal(['# Heading', 'Body'], {}, 'replace-selection')).not.toThrow();
    });
});
