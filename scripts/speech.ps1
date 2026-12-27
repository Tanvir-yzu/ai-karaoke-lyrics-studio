$ErrorActionPreference="Stop"
New-Item -ItemType Directory -Force .local | Out-Null
Add-Type -AssemblyName System.Speech
$voice=New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SelectVoice('Microsoft Huihui Desktop')
$voice.Rate=-3
$voice.SetOutputToWaveFile("$PWD\.local\speech.wav")
$voice.Speak("你好，欢迎来到我们的音乐教室。今天我们一起学习中文。")
$voice.Dispose()
ffmpeg -v error -y -i .local/speech.wav -ac 2 -ar 44100 .local/audio.wav
Copy-Item .local/audio.wav .local/中文.wav
