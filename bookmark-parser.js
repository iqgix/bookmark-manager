/**
 * 书签解析器 - 支持 Chrome 书签格式
 */
class BookmarkParser {
    constructor() {
        this.idCounter = 0;
    }

    /**
     * 解析 Netscape Bookmark 格式的 HTML 文件
     */
    parse(htmlContent) {
        // 创建 DOM 解析器
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlContent, 'text/html');
        
        // 检查解析错误
        const parseError = doc.querySelector('parsererror');
        if (parseError) {
            throw new Error('HTML 解析错误');
        }

        const root = {
            id: this.generateId(),
            type: 'root',
            title: '根目录',
            children: [],
            addDate: null,
            lastModified: null
        };

        // 查找所有 DL 元素
        const dlElements = doc.getElementsByTagName('dl');
        if (dlElements.length === 0) {
            console.warn('No DL element found');
            return root;
        }

        // 解析第一个 DL（根书签列表）
        this.parseDL(dlElements[0], root);

        return root;
    }

    /**
     * 解析 DL 元素 - 兼容 DT/DL 同级与嵌套两种结构
     */
    parseDL(dl, parent) {
        if (!dl) return;

        const children = Array.from(dl.children);
        const consumedDL = new Set();

        for (let i = 0; i < children.length; i++) {
            const child = children[i];
            if (child.tagName !== 'DT') continue;

            const directElements = Array.from(child.children);
            const h3 = directElements.find(el => el.tagName === 'H3');
            const a = directElements.find(el => el.tagName === 'A');

            if (h3) {
                const folder = {
                    id: this.generateId(),
                    type: 'folder',
                    title: this.cleanText(h3.textContent),
                    children: [],
                    addDate: h3.getAttribute('add_date') || h3.getAttribute('ADD_DATE'),
                    lastModified: h3.getAttribute('last_modified') || h3.getAttribute('LAST_MODIFIED'),
                    personalToolbarFolder: (h3.getAttribute('personal_toolbar_folder') || h3.getAttribute('PERSONAL_TOOLBAR_FOLDER')) === 'true'
                };

                let childDL = directElements.find(el => el.tagName === 'DL') || null;

                if (!childDL) {
                    for (let j = i + 1; j < children.length; j++) {
                        if (children[j].tagName === 'DL' && !consumedDL.has(j)) {
                            childDL = children[j];
                            consumedDL.add(j);
                            break;
                        }
                        if (children[j].tagName === 'DT') {
                            break;
                        }
                    }
                }

                if (childDL) {
                    this.parseDL(childDL, folder);
                }

                parent.children.push(folder);
            } else if (a) {
                parent.children.push({
                    id: this.generateId(),
                    type: 'bookmark',
                    title: this.cleanText(a.textContent),
                    url: a.getAttribute('href') || a.getAttribute('HREF'),
                    addDate: a.getAttribute('add_date') || a.getAttribute('ADD_DATE'),
                    icon: a.getAttribute('icon') || a.getAttribute('ICON')
                });
            }
        }
    }

    /**
     * 清理文本
     */
    cleanText(text) {
        if (!text) return '';
        return text.trim().replace(/\s+/g, ' ');
    }

    /**
     * 生成唯一 ID
     */
    generateId() {
        return `bm_${++this.idCounter}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 将书签树转换为 HTML 导出格式
     */
    exportToHTML(bookmarkTree) {
        let html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file.
     It will be read and overwritten.
     DO NOT EDIT! -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
`;

        html += this.exportChildren(bookmarkTree.children, 1);

        html += `</DL><p>
`;

        return html;
    }

    /**
     * 递归导出子节点
     */
    exportChildren(children, indent) {
        if (!children || children.length === 0) {
            return '';
        }

        let html = '';
        const prefix = '    '.repeat(indent);

        for (const child of children) {
            if (child.type === 'folder') {
                const addDate = child.addDate || Math.floor(Date.now() / 1000);
                const lastModified = child.lastModified || addDate;
                const personalToolbar = child.personalToolbarFolder ? ' PERSONAL_TOOLBAR_FOLDER="true"' : '';
                
                html += `${prefix}<DT><H3 ADD_DATE="${addDate}" LAST_MODIFIED="${lastModified}"${personalToolbar}>${this.escapeHtml(child.title)}</H3>\n`;
                html += `${prefix}<DL><p>\n`;
                
                if (child.children && child.children.length > 0) {
                    html += this.exportChildren(child.children, indent + 1);
                }
                
                html += `${prefix}</DL><p>\n`;
            } else if (child.type === 'bookmark') {
                const addDate = child.addDate || Math.floor(Date.now() / 1000);
                const icon = child.icon ? ` ICON="${this.escapeHtml(child.icon)}"` : '';
                
                html += `${prefix}<DT><A HREF="${this.escapeHtml(child.url)}" ADD_DATE="${addDate}"${icon}>${this.escapeHtml(child.title)}</A>\n`;
            }
        }

        return html;
    }

    /**
     * 转义 HTML 特殊字符
     */
    escapeHtml(text) {
        if (!text) return '';
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    /**
     * 扁平化书签树
     */
    flatten(tree) {
        const result = [];
        
        const traverse = (node, path = []) => {
            if (!node) return;

            if (node.type === 'bookmark') {
                result.push({
                    ...node,
                    path: [...path]
                });
            } else if (node.children) {
                const currentPath = node.type === 'root' ? path : [...path, node.title];
                for (const child of node.children) {
                    traverse(child, currentPath);
                }
            }
        };

        traverse(tree);
        return result;
    }

    /**
     * 查找书签
     */
    findBookmark(tree, id) {
        if (!tree) return null;
        
        const search = (node) => {
            if (node.id === id) {
                return node;
            }
            if (node.children) {
                for (const child of node.children) {
                    const found = search(child);
                    if (found) return found;
                }
            }
            return null;
        };

        return search(tree);
    }

    /**
     * 查找父节点
     */
    findParent(tree, id) {
        if (!tree) return null;
        
        const search = (node) => {
            if (node.children) {
                for (const child of node.children) {
                    if (child.id === id) {
                        return node;
                    }
                    const found = search(child);
                    if (found) return found;
                }
            }
            return null;
        };

        return search(tree);
    }

    /**
     * 删除书签
     */
    deleteBookmark(tree, id) {
        const parent = this.findParent(tree, id);
        if (parent && parent.children) {
            const index = parent.children.findIndex(c => c.id === id);
            if (index !== -1) {
                parent.children.splice(index, 1);
                return true;
            }
        }
        return false;
    }

    /**
     * 移动书签
     */
    moveBookmark(tree, bookmarkId, newParentId) {
        const bookmark = this.findBookmark(tree, bookmarkId);
        const newParent = this.findBookmark(tree, newParentId);
        
        if (!bookmark || !newParent || newParent.type === 'bookmark') {
            return false;
        }

        this.deleteBookmark(tree, bookmarkId);
        
        if (!newParent.children) {
            newParent.children = [];
        }
        newParent.children.push(bookmark);
        
        return true;
    }

    /**
     * 获取所有文件夹
     */
    getAllFolders(tree, path = []) {
        let folders = [];
        
        if (tree.type === 'folder' || tree.type === 'root') {
            folders.push({
                id: tree.id,
                title: tree.title,
                path: path.join(' > ')
            });
            
            if (tree.children) {
                for (const child of tree.children) {
                    if (child.type === 'folder') {
                        folders = folders.concat(
                            this.getAllFolders(child, [...path, tree.title])
                        );
                    }
                }
            }
        }
        
        return folders;
    }

    /**
     * 统计书签数量
     */
    getStats(tree) {
        let folders = 0;
        let bookmarks = 0;
        
        const traverse = (node) => {
            if (!node) return;
            
            if (node.type === 'folder') {
                folders++;
            } else if (node.type === 'bookmark') {
                bookmarks++;
            }
            
            if (node.children) {
                for (const child of node.children) {
                    traverse(child);
                }
            }
        };
        
        traverse(tree);
        
        return { folders, bookmarks };
    }

    /**
     * 合并两个书签树
     */
    merge(tree1, tree2, strategy = 'union') {
        const flat1 = this.flatten(tree1);
        const flat2 = this.flatten(tree2);

        let merged = [];

        switch (strategy) {
            case 'union':
                const urlMap = new Map();
                for (const b of flat1) {
                    if (b.url) urlMap.set(b.url, b);
                }
                for (const b of flat2) {
                    if (b.url && !urlMap.has(b.url)) {
                        urlMap.set(b.url, b);
                    }
                }
                merged = Array.from(urlMap.values());
                break;

            case 'intersection':
                const urls2 = new Set(flat2.map(b => b.url).filter(Boolean));
                merged = flat1.filter(b => b.url && urls2.has(b.url));
                break;

            case 'onlyInFirst':
                const urls2Set = new Set(flat2.map(b => b.url).filter(Boolean));
                merged = flat1.filter(b => b.url && !urls2Set.has(b.url));
                break;

            case 'onlyInSecond':
                const urls1Set = new Set(flat1.map(b => b.url).filter(Boolean));
                merged = flat2.filter(b => b.url && !urls1Set.has(b.url));
                break;
        }

        return this.buildTreeFromFlat(merged);
    }

    /**
     * 从扁平列表构建树
     */
    buildTreeFromFlat(bookmarks) {
        const root = {
            id: this.generateId(),
            type: 'root',
            title: '合并后的书签',
            children: []
        };

        // 按路径分组
        const pathMap = new Map();
        
        for (const b of bookmarks) {
            const pathKey = (b.path || []).join('/') || '未分类';
            if (!pathMap.has(pathKey)) {
                pathMap.set(pathKey, []);
            }
            pathMap.get(pathKey).push(b);
        }

        // 构建树
        for (const [path, items] of pathMap) {
            if (path && path !== '未分类') {
                const folderNames = path.split('/').filter(p => p);
                let currentParent = root;
                
                for (const folderName of folderNames) {
                    let folder = currentParent.children.find(c => 
                        c.type === 'folder' && c.title === folderName
                    );
                    
                    if (!folder) {
                        folder = {
                            id: this.generateId(),
                            type: 'folder',
                            title: folderName,
                            children: [],
                            addDate: Math.floor(Date.now() / 1000)
                        };
                        currentParent.children.push(folder);
                    }
                    currentParent = folder;
                }
                
                for (const item of items) {
                    currentParent.children.push({
                        ...item,
                        id: this.generateId()
                    });
                }
            } else {
                for (const item of items) {
                    root.children.push({
                        ...item,
                        id: this.generateId()
                    });
                }
            }
        }

        return root;
    }

    /**
     * 计算两个书签树的差异
     */
    diff(tree1, tree2) {
        const flat1 = this.flatten(tree1);
        const flat2 = this.flatten(tree2);

        const urls1 = new Set(flat1.map(b => b.url).filter(Boolean));
        const urls2 = new Set(flat2.map(b => b.url).filter(Boolean));

        return {
            onlyInFirst: flat1.filter(b => b.url && !urls2.has(b.url)),
            onlyInSecond: flat2.filter(b => b.url && !urls1.has(b.url)),
            inBoth: flat1.filter(b => b.url && urls2.has(b.url)),
            stats: {
                first: { bookmarks: flat1.length, folders: this.getStats(tree1).folders },
                second: { bookmarks: flat2.length, folders: this.getStats(tree2).folders }
            }
        };
    }
}

// 导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = BookmarkParser;
}
