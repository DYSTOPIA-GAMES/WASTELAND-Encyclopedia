// SPDX-FilyCopyrightText: Copyright (c) 2018 iPeng6
// SPDX-License-Identifier: MIT

(function (global, factory) {
  typeof exports === 'object' && typeof module !== 'undefined' ? factory() :
  typeof define === 'function' && define.amd ? define(factory) :
  (factory());
}(this, (function () { 'use strict';

  function styleInject(css, ref) {
    if ( ref === void 0 ) ref = {};
    var insertAt = ref.insertAt;

    if (!css || typeof document === 'undefined') { return; }

    var head = document.head || document.getElementsByTagName('head')[0];
    var style = document.createElement('style');
    style.type = 'text/css';

    if (insertAt === 'top') {
      if (head.firstChild) {
        head.insertBefore(style, head.firstChild);
      } else {
        head.appendChild(style);
      }
    } else {
      head.appendChild(style);
    }

    if (style.styleSheet) {
      style.styleSheet.cssText = css;
    } else {
      style.appendChild(document.createTextNode(css));
    }
  }

  var css = ".sidebar-nav > ul > li ul {\n  display: none;\n}\n\n.app-sub-sidebar {\n  display: none;\n}\n\n.app-sub-sidebar.open {\n  display: block;\n}\n\n.sidebar-nav .open > ul:not(.app-sub-sidebar),\n.sidebar-nav .active:not(.collapse) > ul {\n  display: block;\n}\n\n/* 抖动 */\n.sidebar-nav li.open:not(.collapse) > ul {\n  display: block;\n}\n\n.active + ul.app-sub-sidebar {\n  display: block;\n}\n";
  styleInject(css);

  // Folders the reader opened, keyed by their link href. Docsify rebuilds
  // the sidebar markup on every navigation, so the open state lives here
  // and is restored after each render. Opening one folder never closes
  // another; only clicking that same folder closes it.
  var openFolders = {};

  // The folder a click just toggled, with the state the click chose. The
  // navigation that same click triggers must not undo the choice (closing
  // a folder also navigates to its page, which would reopen it).
  var lastToggle = null;

  function sidebarCollapsePlugin(hook, vm) {
    hook.doneEach(function (html, next) {
      dedupeSidebar();
      var activeNode = getActiveNode();
      addFolderFileClass();
      addLevelClass();
      openActiveToRoot(activeNode);
      restoreOpenFolders();
      lastToggle = null;
      syncScrollTop(activeNode);
      next(html);
    });
    hook.ready(function () {
      document.querySelector('.sidebar-nav').addEventListener('click', handleMenuClick);
    });
  }

  function init() {
    document.addEventListener('scroll', scrollSyncMenuStatus);
  }

  var lastTop; // 侧边栏滚动状态

  function syncScrollTop(activeNode) {
    var sidebar = document.querySelector('.sidebar');

    if (activeNode && lastTop != undefined && sidebar && sidebar.scrollBy) {
      var curTop = activeNode.getBoundingClientRect().top;
      sidebar.scrollBy(0, curTop - lastTop);
    }
  }

  function scrollSyncMenuStatus() {
    requestAnimationFrame(function () {
      var el = document.querySelector('.app-sub-sidebar > .active');

      if (el) {
        el.parentNode.parentNode.querySelectorAll('.app-sub-sidebar').forEach(function (dom) {
          return dom.classList.remove('open');
        });

        while (el.parentNode.classList.contains('app-sub-sidebar')) {
          if (el.parentNode.classList.contains('open')) {
            break;
          } else {
            el.parentNode.classList.add('open');
            el = el.parentNode;
          }
        }
      }
    });
  }

  function handleMenuClick(e) {
    lastTop = e.target.getBoundingClientRect().top;
    var clickedNode = findTagParent(e.target, 'LI', 2);
    if (!clickedNode) return;

    // Only folder rows toggle, and only themselves. File rows just
    // navigate; doneEach then opens their folder and leaves every
    // other open folder as it is.
    if (isFolder(clickedNode)) {
      var open = !clickedNode.classList.contains('open');
      setFolderOpen(clickedNode, open);
      lastToggle = { key: folderKey(clickedNode), open: open, time: Date.now() };
    }

    syncScrollTop(clickedNode);
  }

  function isFolder(li) {
    return !!li.querySelector('ul:not(.app-sub-sidebar)');
  }

  function folderKey(li) {
    var link = li.firstElementChild;
    return link && link.tagName === 'A' ? link.getAttribute('href') : li.textContent;
  }

  function setFolderOpen(li, open) {
    if (open) {
      openFolders[folderKey(li)] = true;
      li.classList.add('open');
      li.classList.remove('collapse');
    } else {
      delete openFolders[folderKey(li)];
      li.classList.remove('open');
      // collapse keeps an active folder hidden: the injected CSS shows
      // .active > ul unless the folder also carries collapse.
      li.classList.add('collapse');
    }
  }

  function restoreOpenFolders() {
    document.querySelectorAll('.sidebar-nav li.folder').forEach(function (li) {
      setFolderOpen(li, !!openFolders[folderKey(li)]);
    });
  }

  function getActiveNode() {
    var node = document.querySelector('.sidebar-nav .active');

    if (!node) {
      var curLink = document.querySelector(".sidebar-nav a[href=\"".concat(decodeURIComponent(location.hash).replace(/ /gi, '%20'), "\"]"));
      node = findTagParent(curLink, 'LI', 2);

      if (node) {
        node.classList.add('active');
      }
    }

    return node;
  }

  function openActiveToRoot(node) {
    if (!node) return;

    node.classList.add('active');

    // Open every folder on the active chain so the current page is
    // visible in the menu, remembering each one. Nothing is closed.
    // The one exception is a folder the reader just clicked shut:
    // that click also navigated here, and it must stay shut.
    var justClosed = lastToggle && !lastToggle.open && Date.now() - lastToggle.time < 3000
      ? lastToggle.key
      : null;

    while (node && node.className !== 'sidebar-nav') {
      if (node.tagName === 'LI' && isFolder(node) && folderKey(node) !== justClosed) {
        setFolderOpen(node, true);
      }

      node = node.parentNode;
    }
  }

  function findTagParent(curNode, tagName, level) {
    if (curNode && curNode.tagName === tagName) return curNode;
    var l = 0;

    while (curNode) {
      l++;
      if (l > level) return;

      if (curNode.parentNode.tagName === tagName) {
        return curNode.parentNode;
      }

      curNode = curNode.parentNode;
    }
  }

  // The menu must never repeat: if _sidebar.md ever lists the same
  // top-level entry twice, keep the first and remove the copies.
  function dedupeSidebar() {
    var seen = {};
    document.querySelectorAll('.sidebar-nav > ul > li').forEach(function (li) {
      var link = li.firstElementChild;
      var key = link && link.tagName === 'A'
        ? link.getAttribute('href') + '|' + link.textContent.trim()
        : li.textContent.trim();
      if (seen[key]) {
        li.remove();
      } else {
        seen[key] = true;
      }
    });
  }

  function addFolderFileClass() {
    document.querySelectorAll('.sidebar-nav li').forEach(function (li) {
      if (li.querySelector('ul:not(.app-sub-sidebar)')) {
        li.classList.add('folder');
      } else {
        li.classList.add('file');
      }
    });
  }

  var displayLevelSeeded = false;

  function addLevelClass() {
    function find(root, level) {
      root && root.childNodes && root.childNodes.forEach(function (child) {
        if (child.classList && child.classList.contains('folder')) {
          child.classList.add("level-".concat(level));

          if (!displayLevelSeeded && window.$docsify && window.$docsify.sidebarDisplayLevel && typeof window.$docsify.sidebarDisplayLevel === 'number' && level <= window.$docsify.sidebarDisplayLevel) {
            setFolderOpen(child, true);
          }

          if (child && child.childNodes.length > 1) {
            find(child.childNodes[1], level + 1);
          }
        }
      });
    }

    find(document.querySelector('.sidebar-nav > ul'), 1);
    displayLevelSeeded = true;
  }

  init();

  var css$1 = "@media screen and (max-width: 768px) {\n  /* 移动端适配 */\n  .markdown-section {\n    max-width: none;\n    padding: 16px;\n  }\n  /* 改变原来按钮热区大小 */\n  .sidebar-toggle {\n    padding: 0 0 10px 10px;\n  }\n  /* my pin */\n  .sidebar-pin {\n    appearance: none;\n    outline: none;\n    position: fixed;\n    bottom: 0;\n    border: none;\n    width: 40px;\n    height: 40px;\n    background: transparent;\n  }\n}\n";
  styleInject(css$1);

  var PIN = 'DOCSIFY_SIDEBAR_PIN_FLAG';

  function init$1() {
    // 响应式尺寸 @media screen and (max-width: 768px)
    if (document.documentElement.clientWidth > 768) return;
    localStorage.setItem(PIN, false); // 添加覆盖标签

    var btn = document.createElement('button');
    btn.classList.add('sidebar-pin');
    btn.onclick = togglePin;
    document.body.append(btn);
    window.addEventListener('load', function () {
      var content = document.querySelector('.content'); // 点击内容区域收起侧边栏

      document.body.onclick = content.onclick = function (e) {
        if (e.target === document.body || e.currentTarget === content) {
          if (localStorage.getItem(PIN) === 'true') {
            togglePin();
          }
        }
      };
    });
  }

  function togglePin() {
    var pin = localStorage.getItem(PIN);
    pin = pin === 'true';
    localStorage.setItem(PIN, !pin);

    if (pin) {
      document.querySelector('.sidebar').style.transform = 'translateX(0)';
      document.querySelector('.content').style.transform = 'translateX(0)';
    } else {
      document.querySelector('.sidebar').style.transform = 'translateX(300px)';
      document.querySelector('.content').style.transform = 'translateX(300px)';
    }
  }

  init$1();

  function install() {
    if (!window.$docsify) {
      console.error('这是一个docsify插件，请先引用docsify库！');
    } else {
      for (var _len = arguments.length, plugins = new Array(_len), _key = 0; _key < _len; _key++) {
        plugins[_key] = arguments[_key];
      }

      $docsify.plugins = plugins.concat($docsify.plugins || []);
    }
  }

  install(sidebarCollapsePlugin);

})));
