Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $voice.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female, [System.Speech.Synthesis.VoiceAge]::Adult, 0, [cultureinfo]'en-US')
  $voice.Rate = -2
  $voice.SetOutputToWaveFile("$PWD\.local\motion.wav")
  $voice.Speak("Look at the moon and the stars. Walk into the green forest. Listen to the waves of the ocean.")
} finally { $voice.Dispose() }
