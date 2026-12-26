// 例1:
//  c:\Apple\Cherry ->  Apple\Cherry
// c:\Banana\Cherry -> Banana\Cherry
//
// 親フォルダも重複する場合は、さらに親のパスとその階層数を付けて、
// 重複を回避する
//
// 例2:
// c:\Apple\Apple\Apple\Banana\Cherry -> Apple..4\Cherry
//        c:\Apple\Apple\Apple\Cherry -> Apple..2\Cherry
//       c:\Apple\Apple\Banana\Cherry ->   c:..4\Cherry
//             c:\Apple\Banana\Cherry ->   c:..3\Cherry
//                    c:\Apple\Cherry ->   c:..2\Cherry

// 省略記号は `..` を使用する。
// `*` や `|` などパスに使えない文字にした方が衝突の可能性を減らせるが、
// `..` の方が馴染みやすいため。
const PathOmissionMark = "..";

const PathDelimiter = "\\";


AddEvent("GetTabName", function (Ctrl) {
	const ownTabPath = GetPath(Ctrl.FolderItem);
	if (!ownTabPath) {
		return;
	}

	const ownTabName = GetTabName(Ctrl.FolderItem, ownTabPath);
	if (!ownTabName) {
		return;
	}

	// 同名タブのパスをすべて取得する。
	const duplicatedTabPaths = [];
	const TCs = te.Ctrls(CTRL_TC, true);

	for (let i = 0; i < TCs.Count; i++) {
		const TC = TCs.Item(i);
		for (let j = 0; j < TC.Count; j++) {
			const otherTab = TC.Item(j);
			if (!otherTab.FolderItem) {
				continue;
			}
			const otherTabPath = GetPath(otherTab.FolderItem);
			if (!otherTabPath) {
				continue;
			}
			const otherTabName = GetTabName(otherTab.FolderItem, otherTabPath);
			if (otherTabName != ownTabName) {
				continue;
			}
			duplicatedTabPaths.push(otherTabPath);
		}
	}

	// 同名タブがすべて同じパスを指している場合は、
	// 区別する必要がないため、そのままの名前を使用する。
	let hasDifferentPath = false;

	for (let i = 0; i < duplicatedTabPaths.length; i++) {
		if (duplicatedTabPaths[i].toLowerCase() != ownTabPath.toLowerCase()) {
			hasDifferentPath = true;
			break;
		}
	}

	if (!hasDifferentPath) {
		return ownTabName;
	}

	return GetUniqueTabName(ownTabPath, ownTabName, duplicatedTabPaths);
});

function GetUniqueTabName(ownTabPath, ownTabName, duplicatedTabPaths) {
	const parts = SplitPath(ownTabPath);
	if (parts.length < 2) {
		return ownTabName;
	}

	// 同じ名前のほかのタブすべてと区別できる、
	// 最短の親パスを探す。
	for (let depth = 1; depth < parts.length; depth++) {
		const parent = parts.slice(-depth - 1, -1).join(PathDelimiter);
		let unique = true;

		for (let i = 0; i < duplicatedTabPaths.length; i++) {
			const otherTabPath = duplicatedTabPaths[i];
			if (otherTabPath.toLowerCase() == ownTabPath.toLowerCase()) {
				continue;
			}

			const other = SplitPath(otherTabPath);
			if (other.length < depth + 1) {
				continue;
			}

			const otherParent = other.slice(-depth - 1, -1).join(PathDelimiter);
			if (otherParent.toLowerCase() == parent.toLowerCase()) {
				unique = false;
				break;
			}
		}

		if (!unique) {
			continue;
		}

		const parentIndex = parts.length - depth - 1;
		let parentName = parts[parentIndex];
		if (parentIndex == 0) {
			// `c:\` to `c:`
			// `\\` to `\`
			parentName = parentName.slice(0, -1);
		}

		if (depth == 1) {
			// 階層数が 1 の場合は親フォルダー名を付けるだけ。
			return parentName + PathDelimiter + ownTabName;
		} else {
			// それ以外は省略記号と階層数を付ける。
			return parentName + PathOmissionMark + depth + PathDelimiter + ownTabName;
		}
	}

	// 利用可能な親フォルダー名では区別できない場合は、
	// 最も深い階層までの親パスを使用する。
	const parent = parts.slice(0, -1).join(PathDelimiter);
	return parent + PathOmissionMark + PathDelimiter + ownTabName;

}

function GetPath(FolderItem) {
	if (!FolderItem.IsFileSystem) {
		// ファイルシステムではないものは非対応。
		// 例:
		// * search-ms:crumb=*.js&crumb=location:C:%5CFoo%5CBar
		// * label:Foo

		// api.OutputDebugString("Not a file system: " + FolderItem.Path);
		return null;
	}

	// api.GetDisplayNameOf だと仮想フォルダー ::{CLSID} が展開されないが、
	// FolderItem.Path だと展開されたため後者を使用する。
	//
	// const path = api.GetDisplayNameOf(
	// 	FolderItem,
	// 	SHGDN_FORPARSING | SHGDN_FORPARSINGEX
	// );
	// // => ::{59031A47-3F72-44A7-89C5-5595FE6B30EE}\Foo
	//
	// const path = FolderItem.Path;
	// // => c:\Users\UserName\Foo
	//
	const path = FolderItem.Path;

	if (!path || !isNaN(path)) {
		return null;
	}

	// Target    Pattern
	// ---------|-------
	// true      C:\Foo\Bar
	// true      \\Server\Share\Foo
	// false     search-ms:crumb=*.js&crumb=location:C:%5CFoo%5CBar
	// false     label:Foo
	// false     ::{CLSID}
	const isAddonTarget = path.match(/^[A-Za-z]:\\|^\\\\/);
	if (!isAddonTarget) {
		return null;
	}

	return path;
}

function GetTabName(FolderItem, path) {
	const name = FolderItem.Name;
	if (!name || !path) {
		return name;
	}

	const fileName = path.slice(path.lastIndexOf(PathDelimiter) + 1);

	// 拡張子が非表示になっている場合は、
	// パスから取得した名前を使用する。
	if (fileName.length > name.length &&
		fileName.substring(0, name.length).toLowerCase() == name.toLowerCase() &&
		fileName.charAt(name.length) == ".") {
		return fileName;
	}

	return name;
}

// Input                       Output
// ---------------------------|------
// "C:\\"                      ["C:\\"]
// "C:\\Foo"                   ["C:\\", "Foo"]
// "C:\\Foo\\Bar"              ["C:\\", "Foo", "Bar"]
// "\\\\Foo\\Bar"              ["\\\\Foo\\, "Bar"]
// "Temp\\Foo"                 ["Temp", "Foo"]
function SplitPath(path) {
	const root = path.match(/^([A-Za-z]:\\|\\\\[^\\]+\\)/);
	let start = root ? root[0].length : 0;
	const prefix = root ? root[0] : "";

	let rest = path.slice(start);
	if (!rest) {
		return prefix ? [prefix] : [];
	}

	const parts = rest.split(PathDelimiter).filter(function (s) {
		return s.length > 0;
	});

	if (prefix) {
		parts.unshift(prefix);
	}

	return parts;
}
