# Shared by the release gate and the compiled About command. No external modules.
function Get-KaraFlowSignature {
    param([string]$Path, [string]$TestPin)
    $ErrorActionPreference = 'Stop'
    $file = Get-Item -LiteralPath $Path
    $sig = Get-AuthenticodeSignature -LiteralPath $file.FullName
    $cert = $sig.SignerCertificate
    $result = [ordered]@{
        file=$file.Name; status='Invalid signature'; windows=$sig.Status.ToString()
        trust='Not established'; publisher=$null; subject=$null; thumbprint=$null
        expires=$null; timestamp='None'; digest=$null; timestampSigner=$null
        sha256=(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
    }
    if ($cert) {
        $result.publisher = $cert.GetNameInfo('SimpleName',$false)
        $result.subject = $cert.Subject
        $result.thumbprint = $cert.Thumbprint
        $result.expires = $cert.NotAfter.ToUniversalTime().ToString('o')
    }
    if ($sig.Status -eq 'NotSigned') { $result.status='Unsigned' }
    elseif ($sig.Status -eq 'HashMismatch') { $result.status='Modified file' }
    elseif ($cert -and $sig.SignatureType -eq 'Authenticode') {
        # Inspect the embedded PE signature, not a catalog signature.
        Add-Type -AssemblyName System.Security
        $stream = [IO.File]::OpenRead($file.FullName)
        $reader = [IO.BinaryReader]::new($stream)
        try {
            $stream.Position=60
            $stream.Position=$reader.ReadUInt32()+24
            $offset=$stream.Position
            $magic=$reader.ReadUInt16()
            if ($magic -eq 523) { $stream.Position=$offset+144 }
            elseif ($magic -eq 267) { $stream.Position=$offset+128 }
            else { throw 'Not a Windows PE file' }
            $stream.Position=$reader.ReadUInt32()
            $length=$reader.ReadUInt32()
            if ($length -lt 9 -or $length -gt 16777216) { throw 'Invalid PE certificate size' }
            $stream.Position+=4
            $cms=[Security.Cryptography.Pkcs.SignedCms]::new()
            $cms.Decode($reader.ReadBytes($length-8))
        } finally { $reader.Dispose() }
        $signer=$cms.SignerInfos[0]
        if ($signer.Certificate.Thumbprint -ne $cert.Thumbprint) { throw 'Inconsistent certificate' }
        $result.digest=$signer.DigestAlgorithm.Value
        if ($sig.TimeStamperCertificate) {
            $result.timestampSigner=$sig.TimeStamperCertificate.Subject
            $result.timestamp='Present'
            foreach ($attr in $signer.UnsignedAttributes) {
                if ($attr.Oid.Value -eq '1.3.6.1.4.1.311.3.3.1') {
                    $token=[Security.Cryptography.Pkcs.SignedCms]::new()
                    $token.Decode($attr.Values[0].RawData)
                    if ($token.ContentInfo.ContentType.Value -eq '1.2.840.113549.1.9.16.1.4') {
                        $result.timestamp='RFC 3161'
                    }
                }
            }
        }
        $expired = $cert.NotAfter -lt (Get-Date)
        if ($cert.Subject -eq $cert.Issuer) {
            $result.status='Untrusted certificate'
            if ($TestPin -and $cert.Thumbprint -eq $TestPin -and $cert.Subject -eq 'CN=KaraFlow Local Test' -and
                $cert.NotBefore -le (Get-Date) -and !$expired) {
                # Accept exactly CERT_E_UNTRUSTEDROOT for a pinned local test, never for production.
                if (-not ('KaraFlowTrust' -as [type])) {
                    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class KaraFlowTrust {
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    class FileData {
        public int size = Marshal.SizeOf(typeof(FileData));
        public string name;
        public IntPtr file, subject;
    }
    [StructLayout(LayoutKind.Sequential)]
    class Data {
        public int size = Marshal.SizeOf(typeof(Data));
        public IntPtr policy, client;
        public int ui=2, revocation=0, choice=1;
        public IntPtr file;
        public int action;
        public IntPtr state,url;
        public int flags,context;
        public IntPtr settings;
    }
    [DllImport("wintrust.dll", ExactSpelling=true)]
    static extern int WinVerifyTrust(IntPtr hwnd,ref Guid action,Data data);
    public static int Verify(string path) {
        var id=new Guid("00AAC56B-CD44-11D0-8CC2-00C04FC295EE");
        var f=new FileData {name=path};
        var p=Marshal.AllocHGlobal(f.size);
        try {
            Marshal.StructureToPtr(f,p,false);
            return WinVerifyTrust(new IntPtr(-1),ref id,new Data {file=p});
        } finally {
            Marshal.DestroyStructure(p,typeof(FileData));
            Marshal.FreeHGlobal(p);
        }
    }
}
"@
                }
                if ([KaraFlowTrust]::Verify($file.FullName) -eq -2146762487) {
                    $result.status='Valid test signature'
                    $result.trust='Self-signed, not publicly trusted'
                }
            }
        } elseif ($sig.Status -eq 'Valid') {
            $result.trust='Windows trusted'
            $result.status='Valid Windows signature'
        } elseif ($sig.Status -in 'UnknownError','NotTrusted') {
            $result.status='Untrusted certificate'
        }
        if ($expired -and $sig.Status -ne 'Valid') { $result.status='Expired certificate' }
    }
    [pscustomobject]$result
}
