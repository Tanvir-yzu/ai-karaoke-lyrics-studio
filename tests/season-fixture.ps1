Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $voice.SelectVoice("Microsoft Huihui Desktop")
  $chars = "春夏秋冬".ToCharArray()
  for ($i=0; $i -lt $chars.Length; $i++) {
    $voice.SetOutputToWaveFile("$PWD\.local\season$i.wav")
    $voice.Speak([string]$chars[$i])
    $voice.SetOutputToNull()
  }
} finally { $voice.Dispose() }
