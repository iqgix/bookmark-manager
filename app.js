/**
 * 书签管理器主应用
 */
class BookmarkManager {
    constructor() {
        this.parser = new BookmarkParser();
        this.chromeBookmarks = null;
        this.edgeBookmarks = null;
        this.mergedBookmarks = null;
        this.currentEdit = null;
    }

    /**
     * 初始化
     */
    init() {
        // 尝试从 localStorage 恢复
        const savedChrome = localStorage.getItem('chromeBookmarks');
        const savedEdge = localStorage.getItem('edgeBookmarks');
        
        if (savedChrome) {
            try {
                this.chromeBookmarks = JSON.parse(savedChrome);
                this.updateUI('chrome');
            } catch (e) {
                console.error('Failed to load chrome bookmarks:', e);
            }
        }
        
        if (savedEdge) {
            try {
                this.edgeBookmarks = JSON.parse(savedEdge);
                this.updateUI('edge');
            } catch (e) {
                console.error('Failed to load edge bookmarks:', e);
            }
        }
    }

    /**
     * 加载文件
     */
    async loadFile(input, type) {
        const file = input.files[0];
        if (!file) return;

        try {
            const content = await file.text();
            const parsed = this.parser.parse(content);
            
            const stats = this.parser.getStats(parsed);
            
            // 更新数据
            if (type === 'chrome') {
                this.chromeBookmarks = parsed;
                localStorage.setItem('chromeBookmarks', JSON.stringify(parsed));
            } else {
                this.edgeBookmarks = parsed;
                localStorage.setItem('edgeBookmarks', JSON.stringify(parsed));
            }

            // 更新 UI
            this.updateUI(type);
            this.showToast(`成功导入: ${stats.folders} 个文件夹, ${stats.bookmarks} 个书签`, 'success');
            
        } catch (error) {
            console.error('Parse error:', error);
            this.showToast('解析失败: ' + error.message, 'error');
            
            const infoEl = document.getElementById(`${type}Info`);
            infoEl.innerHTML = `<span style="color: #ef4444;">❌ 解析失败</span>`;
        }
    }

    /**
     * 更新 UI
     */
    updateUI(type) {
        const bookmarks = type === 'chrome' ? this.chromeBookmarks : this.edgeBookmarks;
        if (!bookmarks) return;

        const stats = this.parser.getStats(bookmarks);
        
        // 更新统计信息
        const statsEl = document.getElementById(`${type}Stats`);
        statsEl.innerHTML = `
            <span>📁 ${stats.folders} 文件夹</span>
            <span>🔖 ${stats.bookmarks} 书签</span>
        `;

        // 更新文件信息
        const infoEl = document.getElementById(`${type}Info`);
        infoEl.innerHTML = `<span style="color: #10b981;">✅ 已导入: ${stats.folders} 文件夹, ${stats.bookmarks} 书签</span>`;

        // 渲染树
        this.renderTree(type, bookmarks);
    }

    /**
     * 渲染书签树
     */
    renderTree(type, node, filter = '', level = 0) {
        const container = document.getElementById(`${type}Tree`);
        
        if (!node) {
            container.innerHTML = `<div class="empty-state">请导入 ${type === 'chrome' ? 'Chrome' : 'Edge'} 书签文件</div>`;
            return;
        }

        // 如果是根节点调用，渲染整个树
        if (level === 0 && node.children) {
            let html = '';
            for (const child of node.children) {
                html += this.renderNode(type, child, filter, 0);
            }
            container.innerHTML = html || '<div class="empty-state">没有书签</div>';
        }
    }

    /**
     * 渲染单个节点
     */
    renderNode(type, node, filter, level) {
        // 过滤检查
        const matchesFilter = filter && (
            (node.title && node.title.toLowerCase().includes(filter.toLowerCase())) ||
            (node.url && node.url.toLowerCase().includes(filter.toLowerCase()))
        );
        
        const shouldShow = !filter || matchesFilter || node.type === 'folder';
        
        if (!shouldShow) return '';

        const indent = level * 16;
        const icon = node.type === 'folder' ? '📁' : '🔖';
        const hasChildren = node.children && node.children.length > 0;
        
        let html = `
            <div class="tree-item ${node.type}" style="padding-left: ${indent + 8}px" data-id="${node.id}" data-type="${type}">
                <span class="tree-icon">${icon}</span>
                <span class="tree-title" onclick="app.selectNode('${type}', '${node.id}')">${this.escapeHtml(node.title || '未命名')}</span>
                <div class="tree-actions">
                    <button onclick="event.stopPropagation(); app.editNode('${type}', '${node.id}')" title="编辑">✏️</button>
                    ${node.type === 'bookmark' ? `<button onclick="event.stopPropagation(); app.openUrl('${this.escapeHtml(node.url)}')" title="打开">🔗</button>` : ''}
                </div>
            </div>
        `;

        // 递归渲染子节点
        if (hasChildren && (filter || level < 2)) {
            let childrenHtml = '';
            for (const child of node.children) {
                const childHtml = this.renderNode(type, child, filter, level + 1);
                if (childHtml) childrenHtml += childHtml;
            }
            if (childrenHtml && !filter) {
                html += `<div class="tree-children" style="display: ${level < 1 ? 'block' : 'none'}">${childrenHtml}</div>`;
            } else if (childrenHtml) {
                html += `<div class="tree-children" style="display: block">${childrenHtml}</div>`;
            }
        }

        return html;
    }

    /**
     * 搜索树
     */
    searchTree(type, query) {
        const bookmarks = type === 'chrome' ? this.chromeBookmarks : this.edgeBookmarks;
        this.renderTree(type, bookmarks, query);
    }

    /**
     * 选择节点
     */
    selectNode(type, id) {
        const bookmarks = type === 'chrome' ? this.chromeBookmarks : this.edgeBookmarks;
        const node = this.parser.findBookmark(bookmarks, id);
        
        if (!node) return;

        // 切换子节点显示
        const item = document.querySelector(`#${type}Tree .tree-item[data-id="${id}"]`);
        if (item) {
            const children = item.nextElementSibling;
            if (children && children.classList.contains('tree-children')) {
                const isVisible = children.style.display !== 'none';
                children.style.display = isVisible ? 'none' : 'block';
                
                // 更新图标
                const icon = item.querySelector('.tree-icon');
                if (icon) {
                    icon.textContent = isVisible ? '📁' : '📂';
                }
            }
        }
    }

    /**
     * 编辑节点
     */
    editNode(type, id) {
        const bookmarks = type === 'chrome' ? this.chromeBookmarks : this.edgeBookmarks;
        const node = this.parser.findBookmark(bookmarks, id);
        
        if (!node) return;

        this.currentEdit = { type, id, node };
        
        document.getElementById('editId').value = id;
        document.getElementById('editSource').value = type;
        document.getElementById('editTitle').value = node.title || '';
        document.getElementById('editUrl').value = node.url || '';
        
        // 文件夹隐藏 URL 字段
        const urlGroup = document.getElementById('urlGroup');
        urlGroup.style.display = node.type === 'folder' ? 'none' : 'block';

        document.getElementById('editModal').classList.remove('hidden');
    }

    /**
     * 保存编辑
     */
    saveEdit() {
        if (!this.currentEdit) return;

        const { type, node } = this.currentEdit;
        const title = document.getElementById('editTitle').value.trim();
        const url = document.getElementById('editUrl').value.trim();

        if (!title) {
            this.showToast('请输入标题', 'warning');
            return;
        }

        node.title = title;
        if (node.type === 'bookmark') {
            node.url = url;
        }

        // 保存到 localStorage
        if (type === 'chrome') {
            localStorage.setItem('chromeBookmarks', JSON.stringify(this.chromeBookmarks));
        } else {
            localStorage.setItem('edgeBookmarks', JSON.stringify(this.edgeBookmarks));
        }

        this.updateUI(type);
        this.closeModal();
        this.showToast('保存成功', 'success');
    }

    /**
     * 删除当前节点
     */
    deleteCurrent() {
        if (!this.currentEdit) return;

        const { type, id, node } = this.currentEdit;
        
        if (!confirm(`确定要删除 "${node.title}" 吗？`)) return;

        const bookmarks = type === 'chrome' ? this.chromeBookmarks : this.edgeBookmarks;
        this.parser.deleteBookmark(bookmarks, id);

        // 保存
        if (type === 'chrome') {
            localStorage.setItem('chromeBookmarks', JSON.stringify(this.chromeBookmarks));
        } else {
            localStorage.setItem('edgeBookmarks', JSON.stringify(this.edgeBookmarks));
        }

        this.updateUI(type);
        this.closeModal();
        this.showToast('删除成功', 'success');
    }

    /**
     * 关闭模态框
     */
    closeModal() {
        document.getElementById('editModal').classList.add('hidden');
        this.currentEdit = null;
    }

    /**
     * 打开 URL
     */
    openUrl(url) {
        if (url) {
            window.open(url, '_blank', 'noopener,noreferrer');
        }
    }

    /**
     * 显示面板
     */
    showPanel(name) {
        // 隐藏所有面板
        document.getElementById('importPanel').classList.add('hidden');
        document.getElementById('diffPanel').classList.add('hidden');
        document.getElementById('mergePanel').classList.add('hidden');
        document.getElementById('mainPanel').classList.add('hidden');

        // 显示指定面板
        if (name === 'import') {
            document.getElementById('importPanel').classList.remove('hidden');
            document.getElementById('mainPanel').classList.remove('hidden');
        } else if (name === 'diff') {
            this.showDiff();
        } else if (name === 'merge') {
            document.getElementById('mergePanel').classList.remove('hidden');
            this.updateMergePreview();
        }
    }

    /**
     * 显示差异对比
     */
    showDiff() {
        if (!this.chromeBookmarks || !this.edgeBookmarks) {
            this.showToast('请先导入两个书签文件', 'warning');
            return;
        }

        const diff = this.parser.diff(this.chromeBookmarks, this.edgeBookmarks);

        // 仅在 Chrome 中
        document.getElementById('diffOnlyInChrome').innerHTML = 
            diff.onlyInFirst.map(b => this.createDiffItem(b, 'chrome')).join('') || 
            '<div class="diff-empty">无</div>';

        // 仅在 Edge 中
        document.getElementById('diffOnlyInEdge').innerHTML = 
            diff.onlyInSecond.map(b => this.createDiffItem(b, 'edge')).join('') || 
            '<div class="diff-empty">无</div>';

        // 共同书签
        document.getElementById('diffCommon').innerHTML = 
            diff.inBoth.slice(0, 100).map(b => this.createDiffItem(b, 'common')).join('') + 
            (diff.inBoth.length > 100 ? `<div class="diff-more">...还有 ${diff.inBoth.length - 100} 个</div>` : '') || 
            '<div class="diff-empty">无</div>';

        // 统计摘要
        document.getElementById('diffSummary').innerHTML = `
            <div class="stat-box">
                <span class="stat-number">${diff.stats.first.bookmarks}</span>
                <span class="stat-label">Chrome 书签</span>
            </div>
            <div class="stat-box">
                <span class="stat-number">${diff.stats.second.bookmarks}</span>
                <span class="stat-label">Edge 书签</span>
            </div>
            <div class="stat-box">
                <span class="stat-number">${diff.onlyInFirst.length}</span>
                <span class="stat-label">仅 Chrome</span>
            </div>
            <div class="stat-box">
                <span class="stat-number">${diff.onlyInSecond.length}</span>
                <span class="stat-label">仅 Edge</span>
            </div>
            <div class="stat-box">
                <span class="stat-number">${diff.inBoth.length}</span>
                <span class="stat-label">共同书签</span>
            </div>
        `;

        document.getElementById('diffPanel').classList.remove('hidden');
    }

    /**
     * 创建差异项
     */
    createDiffItem(bookmark, type) {
        const icon = type === 'common' ? '🔵' : type === 'chrome' ? '🟢' : '🟠';
        return `
            <div class="diff-item ${type}">
                <span class="diff-icon">${icon}</span>
                <span class="diff-title" title="${this.escapeHtml(bookmark.url || '')}">${this.escapeHtml(bookmark.title || '未命名')}</span>
                <span class="diff-path">${this.escapeHtml(bookmark.path.join(' > '))}</span>
            </div>
        `;
    }

    /**
     * 更新合并预览
     */
    updateMergePreview() {
        if (!this.chromeBookmarks || !this.edgeBookmarks) {
            document.getElementById('mergePreviewStats').innerHTML = '请先导入两个书签文件';
            document.getElementById('mergePreviewTree').innerHTML = '';
            return;
        }

        const strategy = document.querySelector('input[name="mergeStrategy"]:checked')?.value || 'union';
        this.mergedBookmarks = this.parser.merge(this.chromeBookmarks, this.edgeBookmarks, strategy);
        
        const stats = this.parser.getStats(this.mergedBookmarks);
        
        document.getElementById('mergePreviewStats').innerHTML = `
            <span class="merge-stat">📁 ${stats.folders} 文件夹</span>
            <span class="merge-stat">🔖 ${stats.bookmarks} 书签</span>
        `;

        // 渲染合并后的树（简化版）
        document.getElementById('mergePreviewTree').innerHTML = this.renderMergedTree(this.mergedBookmarks);
    }

    /**
     * 渲染合并树
     */
    renderMergedTree(node, level = 0) {
        if (!node.children || node.children.length === 0) return '';

        let html = '<ul class="merged-tree">';
        
        for (const child of node.children) {
            const icon = child.type === 'folder' ? '📁' : '🔖';
            html += `<li style="padding-left: ${level * 16}px">${icon} ${this.escapeHtml(child.title || '未命名')}</li>`;
            
            if (child.children && child.children.length > 0) {
                html += this.renderMergedTree(child, level + 1);
            }
        }

        html += '</ul>';
        return html;
    }

    /**
     * 应用合并结果
     */
    applyMerge() {
        if (!this.mergedBookmarks) {
            this.showToast('请先生成合并预览', 'warning');
            return;
        }

        // 下载合并后的文件
        const html = this.parser.exportToHTML(this.mergedBookmarks);
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = 'merged_bookmarks.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        this.showToast('合并文件已下载', 'success');
    }

    /**
     * 导出书签
     */
    exportBookmarks() {
        if (!this.chromeBookmarks && !this.edgeBookmarks) {
            this.showToast('请先导入书签', 'warning');
            return;
        }

        // 默认导出合并结果，如果没有则导出第一个可用的
        const bookmarks = this.mergedBookmarks || this.chromeBookmarks || this.edgeBookmarks;
        
        const html = this.parser.exportToHTML(bookmarks);
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = 'bookmarks_export.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        this.showToast('书签已导出', 'success');
    }

    /**
     * 显示 Toast 提示
     */
    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 12px 24px;
            background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : type === 'warning' ? '#f59e0b' : '#3b82f6'};
            color: white;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            z-index: 9999;
            font-size: 14px;
            animation: slideIn 0.3s ease;
        `;
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    /**
     * 转义 HTML
     */
    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// 初始化
const app = new BookmarkManager();

document.addEventListener('DOMContentLoaded', () => {
    app.init();
});

// 点击模态框外部关闭
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        app.closeModal();
    }
});
