Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "E:\t3\.t3\projects\gamedev"
sh.Run """C:\Program Files\nodejs\node.exe"" ""E:\t3\.t3\projects\gamedev\scripts\service-host.mjs""", 0, True
